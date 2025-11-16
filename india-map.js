/* ========================================
   AQUASYNC INDIA — COMPLETE MAP DASHBOARD
   Real-time water quality monitoring for India
   Leaflet + GeoJSON + Premium Animations
   ======================================== */

(function() {
  'use strict';

  // ========================================
  // INDIAN STATES DATA MODEL
  // ========================================
  
  const INDIAN_STATES = {
    'AP': { name: 'Andhra Pradesh', pollution: 45, water: 60, purify: 30, history: [], lat: 15.9129, lng: 79.7400 },
    'AR': { name: 'Arunachal Pradesh', pollution: 18, water: 90, purify: 80, history: [], lat: 28.2180, lng: 94.7278 },
    'AS': { name: 'Assam', pollution: 52, water: 55, purify: 40, history: [], lat: 26.2006, lng: 92.9376 },
    'BR': { name: 'Bihar', pollution: 68, water: 42, purify: 25, history: [], lat: 25.0961, lng: 85.3131 },
    'CT': { name: 'Chhattisgarh', pollution: 41, water: 65, purify: 50, history: [], lat: 21.2787, lng: 81.8661 },
    'GA': { name: 'Goa', pollution: 32, water: 78, purify: 70, history: [], lat: 15.2993, lng: 74.1240 },
    'GJ': { name: 'Gujarat', pollution: 58, water: 48, purify: 35, history: [], lat: 22.2587, lng: 71.1924 },
    'HR': { name: 'Haryana', pollution: 72, water: 38, purify: 20, history: [], lat: 29.0588, lng: 76.0856 },
    'HP': { name: 'Himachal Pradesh', pollution: 22, water: 88, purify: 75, history: [], lat: 31.1048, lng: 77.1734 },
    'JH': { name: 'Jharkhand', pollution: 55, water: 52, purify: 42, history: [], lat: 23.6102, lng: 85.2799 },
    'KA': { name: 'Karnataka', pollution: 48, water: 58, purify: 45, history: [], lat: 15.3173, lng: 75.7139 },
    'KL': { name: 'Kerala', pollution: 35, water: 75, purify: 68, history: [], lat: 10.8505, lng: 76.2711 },
    'MP': { name: 'Madhya Pradesh', pollution: 50, water: 56, purify: 48, history: [], lat: 22.9734, lng: 78.6569 },
    'MH': { name: 'Maharashtra', pollution: 62, water: 45, purify: 32, history: [], lat: 19.7515, lng: 75.7139 },
    'MN': { name: 'Manipur', pollution: 28, water: 82, purify: 72, history: [], lat: 24.6637, lng: 93.9063 },
    'ML': { name: 'Meghalaya', pollution: 25, water: 85, purify: 78, history: [], lat: 25.4670, lng: 91.3662 },
    'MZ': { name: 'Mizoram', pollution: 20, water: 88, purify: 80, history: [], lat: 23.1645, lng: 92.9376 },
    'NL': { name: 'Nagaland', pollution: 24, water: 86, purify: 76, history: [], lat: 26.1584, lng: 94.5624 },
    'OD': { name: 'Odisha', pollution: 46, water: 59, purify: 47, history: [], lat: 20.9517, lng: 85.0985 },
    'PB': { name: 'Punjab', pollution: 75, water: 35, purify: 18, history: [], lat: 31.1471, lng: 75.3412 },
    'RJ': { name: 'Rajasthan', pollution: 54, water: 50, purify: 38, history: [], lat: 27.0238, lng: 74.2179 },
    'SK': { name: 'Sikkim', pollution: 15, water: 92, purify: 85, history: [], lat: 27.5330, lng: 88.5122 },
    'TN': { name: 'Tamil Nadu', pollution: 44, water: 62, purify: 52, history: [], lat: 11.1271, lng: 78.6569 },
    'TG': { name: 'Telangana', pollution: 49, water: 57, purify: 46, history: [], lat: 18.1124, lng: 79.0193 },
    'TR': { name: 'Tripura', pollution: 30, water: 80, purify: 74, history: [], lat: 23.9408, lng: 91.9882 },
    'UP': { name: 'Uttar Pradesh', pollution: 70, water: 40, purify: 22, history: [], lat: 26.8467, lng: 80.9462 },
    'UT': { name: 'Uttarakhand', pollution: 26, water: 84, purify: 76, history: [], lat: 30.0668, lng: 79.0193 },
    'WB': { name: 'West Bengal', pollution: 56, water: 51, purify: 41, history: [], lat: 22.9868, lng: 87.8550 },
    'DL': { name: 'Delhi', pollution: 78, water: 32, purify: 15, history: [], lat: 28.7041, lng: 77.1025 },
    'JK': { name: 'Jammu & Kashmir', pollution: 21, water: 87, purify: 77, history: [], lat: 33.7782, lng: 76.5762 },
    'LA': { name: 'Ladakh', pollution: 12, water: 94, purify: 88, history: [], lat: 34.1526, lng: 77.5771 }
  };

  // ========================================
  // STATE MANAGEMENT
  // ========================================
  
  let selectedStateCode = 'DL'; // Default: Delhi
  let map = null;
  let stateMarkers = {};
  let updateInterval = null;
  let alertDismissed = false;
  let lastAlertMessage = null;
  let searchQuery = '';

  // ========================================
  // DOM REFERENCES
  // ========================================
  
  const DOM = {
    // Header
    lastUpdated: document.getElementById('lastUpdated'),
    themeToggle: document.getElementById('themeToggle'),
    
    // Alert
    alertBanner: document.getElementById('alertBanner'),
    alertText: document.getElementById('alertText'),
    dismissAlert: document.getElementById('dismissAlert'),
    
    // Sidebar
    stateList: document.getElementById('stateList'),
    stateSelect: document.getElementById('stateSelect'),
    spikeBtn: document.getElementById('spikeBtn'),
    purifyBtn: document.getElementById('purifyBtn'),
    
    // Map
    mapContainer: document.getElementById('map'),
    
    // Detail Panel
    detailPanel: document.getElementById('detailPanel'),
    stateName: document.getElementById('stateName'),
    statusBadge: document.getElementById('statusBadge'),
    pollutionVal: document.getElementById('pollutionVal'),
    waterVal: document.getElementById('waterVal'),
    purifyBar: document.getElementById('purifyBar'),
    purifyText: document.getElementById('purifyText'),
    sparkline: document.getElementById('spark'),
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
  
  const getStateColor = (pollution) => {
    if (pollution > 70) return '#ef4444'; // Red
    if (pollution > 40) return '#f59e0b'; // Amber
    return '#10b981'; // Green
  };

  // ========================================
  // INITIALIZATION - Seed History Data
  // ========================================
  
  Object.keys(INDIAN_STATES).forEach(code => {
    const state = INDIAN_STATES[code];
    state.history = [];
    for (let i = 0; i < 20; i++) {
      const timestamp = now() - (20 - i) * 5000;
      const variance = Math.random() * 10 - 5;
      state.history.push({
        timestamp,
        pollution: clamp(state.pollution + variance, 0, 100)
      });
    }
  });

  // ========================================
  // MAP INITIALIZATION
  // ========================================
  
  /**
   * Initialize Leaflet map centered on India
   */
  function initMap() {
    // Create map centered on India
    map = L.map('map', {
      center: [22.5, 78.9], // Center of India
      zoom: 5,
      minZoom: 4,
      maxZoom: 10,
      zoomControl: true,
      attributionControl: false
    });

    // Add dark tile layer
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; OpenStreetMap contributors &copy; CARTO',
      subdomains: 'abcd',
      maxZoom: 20
    }).addTo(map);

    // Add state markers
    addStateMarkers();
    
    console.log('🗺️ India map initialized');
  }

  /**
   * Add circular markers for each Indian state
   */
  function addStateMarkers() {
    Object.keys(INDIAN_STATES).forEach(code => {
      const state = INDIAN_STATES[code];
      const status = getStatusLevel(state.pollution, state.water);
      const color = getStateColor(state.pollution);
      
      // Create circle marker
      const marker = L.circleMarker([state.lat, state.lng], {
        radius: 12,
        fillColor: color,
        color: '#ffffff',
        weight: 2,
        opacity: 0.8,
        fillOpacity: 0.6,
        className: 'state-marker'
      }).addTo(map);
      
      // Add popup
      marker.bindPopup(createPopupContent(code, state), {
        className: 'state-popup'
      });
      
      // Click handler
      marker.on('click', () => {
        selectState(code);
      });
      
      // Store reference
      stateMarkers[code] = marker;
    });
  }

  /**
   * Create popup HTML content
   */
  function createPopupContent(code, state) {
    const status = getStatusLevel(state.pollution, state.water);
    return `
      <div class="state-popup-title">${state.name}</div>
      <div class="state-popup-stat">
        <span class="state-popup-label">Pollution:</span>
        <span class="state-popup-value" style="color: ${getStateColor(state.pollution)}">${state.pollution}%</span>
      </div>
      <div class="state-popup-stat">
        <span class="state-popup-label">Water Quality:</span>
        <span class="state-popup-value">${state.water}%</span>
      </div>
      <div class="state-popup-stat">
        <span class="state-popup-label">Status:</span>
        <span class="state-popup-value">${getStatusLabel(status)}</span>
      </div>
      <button class="state-popup-btn" onclick="window.selectStateFromPopup('${code}')">View Details</button>
    `;
  }

  /**
   * Update all map markers with current data
   */
  function updateMapMarkers() {
    Object.keys(INDIAN_STATES).forEach(code => {
      const state = INDIAN_STATES[code];
      const marker = stateMarkers[code];
      const color = getStateColor(state.pollution);
      
      if (marker) {
        marker.setStyle({
          fillColor: color,
          fillOpacity: code === selectedStateCode ? 0.9 : 0.6,
          radius: code === selectedStateCode ? 16 : 12
        });
        
        // Update popup content
        marker.setPopupContent(createPopupContent(code, state));
      }
    });
  }

  // ========================================
  // RENDER FUNCTIONS
  // ========================================
  
  /**
   * Filter states based on search query
   */
  function matchesSearch(state) {
    if (!searchQuery) return true;
    
    const searchableText = [
      state.name,
      getStatusLabel(getStatusLevel(state.pollution, state.water)),
      `${state.pollution}%`,
      `${state.water}%`
    ].join(' ').toLowerCase();
    
    return searchableText.includes(searchQuery);
  }

  /**
   * Render sidebar state list
   */
  function renderStateList() {
    DOM.stateList.innerHTML = '';
    
    const filteredStates = Object.keys(INDIAN_STATES)
      .map(code => ({ code, ...INDIAN_STATES[code] }))
      .filter(matchesSearch)
      .sort((a, b) => a.name.localeCompare(b.name));
    
    if (filteredStates.length === 0) {
      DOM.stateList.innerHTML = '<li class="no-results">No states found</li>';
      return;
    }
    
    filteredStates.forEach(state => {
      const status = getStatusLevel(state.pollution, state.water);
      const isActive = state.code === selectedStateCode;
      
      const li = document.createElement('li');
      li.className = isActive ? 'active' : '';
      li.tabIndex = 0;
      li.setAttribute('role', 'listitem');
      
      li.innerHTML = `
        <div class="region-info">
          <div class="region-title">${state.name}</div>
          <div class="region-stat">Water: ${state.water}%</div>
        </div>
        <div class="region-badge ${status}">${state.pollution}%</div>
      `;
      
      li.addEventListener('click', () => selectState(state.code));
      li.addEventListener('keypress', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          selectState(state.code);
        }
      });
      
      DOM.stateList.appendChild(li);
    });
  }

  /**
   * Render state select dropdown
   */
  function renderStateSelect() {
    DOM.stateSelect.innerHTML = '<option value="">Select a state...</option>';
    
    Object.keys(INDIAN_STATES)
      .sort((a, b) => INDIAN_STATES[a].name.localeCompare(INDIAN_STATES[b].name))
      .forEach(code => {
        const option = document.createElement('option');
        option.value = code;
        option.textContent = INDIAN_STATES[code].name;
        DOM.stateSelect.appendChild(option);
      });
    
    DOM.stateSelect.value = selectedStateCode;
  }

  /**
   * Update detail panel with selected state info
   */
  function updateDetailPanel() {
    const state = INDIAN_STATES[selectedStateCode];
    if (!state) return;
    
    const status = getStatusLevel(state.pollution, state.water);
    
    // Update header
    DOM.stateName.textContent = state.name;
    DOM.statusBadge.className = `status-badge status-${status}`;
    DOM.statusBadge.textContent = getStatusLabel(status);
    
    // Update metrics
    DOM.pollutionVal.textContent = `${state.pollution}%`;
    DOM.waterVal.textContent = `${state.water}%`;
    
    // Update progress bar
    DOM.purifyBar.style.width = `${state.purify}%`;
    DOM.purifyText.textContent = `${state.purify}%`;
    
    // Update sparkline
    renderSparkline(state.history);
  }

  /**
   * Render sparkline chart
   */
  function renderSparkline(history) {
    // Remove existing path
    const existingPath = DOM.sparkline.querySelector('#sparkline-path');
    if (existingPath) existingPath.remove();
    
    if (history.length < 2) return;
    
    const width = 300;
    const height = 80;
    const padding = 5;
    
    // Calculate min/max for scaling
    const values = history.map(d => d.pollution);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const range = max - min || 1;
    
    // Generate path
    const points = history.map((d, i) => {
      const x = (i / (history.length - 1)) * width;
      const y = height - padding - ((d.pollution - min) / range) * (height - 2 * padding);
      return `${x},${y}`;
    });
    
    const pathData = `M ${points.join(' L ')}`;
    
    // Create path element
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('id', 'sparkline-path');
    path.setAttribute('d', pathData);
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', '#06b6d4');
    path.setAttribute('stroke-width', '2');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
    
    DOM.sparkline.appendChild(path);
  }

  // ========================================
  // USER ACTIONS
  // ========================================
  
  /**
   * Select a state
   */
  function selectState(code) {
    if (!INDIAN_STATES[code]) return;
    
    selectedStateCode = code;
    const state = INDIAN_STATES[code];
    
    // Update UI
    renderStateList();
    updateDetailPanel();
    updateMapMarkers();
    
    // Pan map to state
    if (map) {
      map.flyTo([state.lat, state.lng], 6, {
        duration: 1
      });
    }
    
    // Update dropdown
    DOM.stateSelect.value = code;
    
    console.log(`📍 Selected state: ${state.name}`);
  }

  /**
   * Simulate pollution spike
   */
  function spikeState(code) {
    const state = INDIAN_STATES[code];
    if (!state) return;
    
    state.pollution = clamp(state.pollution + 15, 0, 100);
    state.water = clamp(state.water - 10, 0, 100);
    
    renderStateList();
    updateDetailPanel();
    updateMapMarkers();
    checkAlerts();
    
    console.log(`⚠️ Pollution spike in ${state.name}: ${state.pollution}%`);
  }

  /**
   * Activate purifier
   */
  function purifyState(code) {
    const state = INDIAN_STATES[code];
    if (!state) return;
    
    state.pollution = clamp(state.pollution - 10, 0, 100);
    state.water = clamp(state.water + 8, 0, 100);
    state.purify = clamp(state.purify + 15, 0, 100);
    
    renderStateList();
    updateDetailPanel();
    updateMapMarkers();
    checkAlerts();
    
    console.log(`✅ Purifier activated in ${state.name}`);
  }

  /**
   * Export state CSV
   */
  function exportStateCSV(code) {
    const state = INDIAN_STATES[code];
    if (!state) return;
    
    const headers = ['Timestamp', 'ISO Date', 'State', 'Pollution Level (%)'];
    const rows = state.history.map(entry => {
      const date = new Date(entry.timestamp);
      return [
        entry.timestamp,
        date.toISOString(),
        state.name,
        entry.pollution
      ];
    });
    
    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.join(','))
    ].join('\n');
    
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const filename = `${code}_${state.name.replace(/\s+/g, '_')}_pollution_${Date.now()}.csv`;
    
    link.setAttribute('href', url);
    link.setAttribute('download', filename);
    link.style.visibility = 'hidden';
    
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    URL.revokeObjectURL(url);
    
    console.log(`💾 Exported CSV for ${state.name}`);
  }

  // ========================================
  // SIMULATION & UPDATES
  // ========================================
  
  /**
   * Simulate data update (random walk)
   */
  function simulateDataUpdate() {
    Object.keys(INDIAN_STATES).forEach(code => {
      const state = INDIAN_STATES[code];
      
      // Random walk pollution
      const pollutionDelta = (Math.random() - 0.5) * 6;
      state.pollution = clamp(state.pollution + pollutionDelta, 0, 100);
      
      // Random walk water
      const waterDelta = (Math.random() - 0.5) * 4;
      state.water = clamp(state.water + waterDelta, 0, 100);
      
      // Purify slowly increases if pollution is low
      if (state.pollution < 40) {
        state.purify = clamp(state.purify + 2, 0, 100);
      }
      
      // Add to history
      state.history.push({
        timestamp: now(),
        pollution: state.pollution
      });
      
      // Keep only last 20 entries
      if (state.history.length > 20) {
        state.history.shift();
      }
    });
    
    // Update UI
    renderStateList();
    updateDetailPanel();
    updateMapMarkers();
    checkAlerts();
    updateLastUpdatedTime();
  }

  /**
   * Check for alerts
   */
  function checkAlerts() {
    if (alertDismissed) return;
    
    const criticalStates = Object.keys(INDIAN_STATES)
      .filter(code => {
        const state = INDIAN_STATES[code];
        return state.pollution > 70 || state.water < 30;
      })
      .map(code => INDIAN_STATES[code].name);
    
    if (criticalStates.length > 0) {
      const message = `⚠️ Critical pollution levels detected in: ${criticalStates.join(', ')}`;
      
      if (message !== lastAlertMessage) {
        showAlert(message);
        playAlertSound();
        lastAlertMessage = message;
      }
    }
  }

  /**
   * Show alert banner
   */
  function showAlert(message) {
    DOM.alertText.textContent = message;
    DOM.alertBanner.classList.remove('hidden');
    alertDismissed = false;
  }

  /**
   * Play alert sound
   */
  function playAlertSound() {
    try {
      const audioContext = new (window.AudioContext || window.webkitAudioContext)();
      const oscillator = audioContext.createOscillator();
      const gainNode = audioContext.createGain();
      
      oscillator.connect(gainNode);
      gainNode.connect(audioContext.destination);
      
      oscillator.frequency.value = 520;
      oscillator.type = 'sine';
      
      gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.5);
      
      oscillator.start(audioContext.currentTime);
      oscillator.stop(audioContext.currentTime + 0.5);
    } catch (e) {
      console.warn('Audio playback failed:', e);
    }
  }

  /**
   * Update last updated timestamp
   */
  function updateLastUpdatedTime() {
    DOM.lastUpdated.textContent = `Updated ${formatTime(now())}`;
  }

  // ========================================
  // SEARCH FUNCTIONALITY
  // ========================================
  
  function filterStates(query) {
    searchQuery = query.toLowerCase().trim();
    renderStateList();
  }

  // ========================================
  // THEME TOGGLE
  // ========================================
  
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
  
  function setupEventListeners() {
    // Sidebar controls
    DOM.stateSelect.addEventListener('change', (e) => {
      if (e.target.value) selectState(e.target.value);
    });
    
    DOM.spikeBtn.addEventListener('click', () => {
      if (DOM.stateSelect.value) spikeState(DOM.stateSelect.value);
    });
    
    DOM.purifyBtn.addEventListener('click', () => {
      if (DOM.stateSelect.value) purifyState(DOM.stateSelect.value);
    });
    
    // Detail panel actions
    DOM.exportCSV.addEventListener('click', () => exportStateCSV(selectedStateCode));
    
    // Alert dismiss
    DOM.dismissAlert.addEventListener('click', () => {
      DOM.alertBanner.classList.add('hidden');
      alertDismissed = true;
    });
    
    // Theme toggle
    DOM.themeToggle.addEventListener('click', toggleTheme);
    
    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      // State number shortcuts (1-9)
      if (e.key >= '1' && e.key <= '9') {
        const index = parseInt(e.key) - 1;
        const codes = Object.keys(INDIAN_STATES).sort((a, b) => 
          INDIAN_STATES[a].name.localeCompare(INDIAN_STATES[b].name)
        );
        if (codes[index]) selectState(codes[index]);
      }
    });
  }

  // ========================================
  // API INTEGRATION (READY FOR REAL DATA)
  // ========================================
  
  /**
   * Fetch real data from API (example implementation)
   * Recommended APIs:
   * - CPCB: https://app.cpcbccr.com/ccr_docs/
   * - data.gov.in: https://data.gov.in/
   * - CWC: http://cwc.gov.in/
   */
  async function fetchRealDataFromAPI() {
    try {
      // Example API endpoint (replace with real API)
      const response = await fetch('https://api.example.com/india-water-quality', {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          // Add API key if required
          // 'Authorization': 'Bearer YOUR_API_KEY'
        }
      });
      
      if (!response.ok) {
        throw new Error(`API error: ${response.status}`);
      }
      
      const data = await response.json();
      
      // Expected format:
      // {
      //   "DL": {"pollution": 78, "water": 32, "purify": 15},
      //   "MH": {"pollution": 62, "water": 45, "purify": 32},
      //   ...
      // }
      
      // Update state data
      Object.keys(data).forEach(code => {
        if (INDIAN_STATES[code]) {
          INDIAN_STATES[code].pollution = data[code].pollution;
          INDIAN_STATES[code].water = data[code].water;
          INDIAN_STATES[code].purify = data[code].purify;
          
          // Add to history
          INDIAN_STATES[code].history.push({
            timestamp: now(),
            pollution: data[code].pollution
          });
          
          if (INDIAN_STATES[code].history.length > 20) {
            INDIAN_STATES[code].history.shift();
          }
        }
      });
      
      // Update UI
      renderStateList();
      updateDetailPanel();
      updateMapMarkers();
      checkAlerts();
      updateLastUpdatedTime();
      
      console.log('✅ Real data fetched from API');
      
    } catch (error) {
      console.error('❌ Failed to fetch real data:', error);
      showAlert('⚠️ Failed to fetch real-time data. Using simulated data.');
    }
  }

  // ========================================
  // INITIALIZATION
  // ========================================
  
  function initializeApp() {
    console.log('🌊 AquaSync India — Initializing...');
    
    // Apply saved theme
    const savedTheme = localStorage.getItem('aquasync_theme');
    if (savedTheme === 'light') {
      document.documentElement.setAttribute('data-theme', 'light');
    }
    
    // Initialize map
    initMap();
    
    // Initial render
    renderStateList();
    renderStateSelect();
    updateDetailPanel();
    checkAlerts();
    updateLastUpdatedTime();
    
    // Setup event listeners
    setupEventListeners();
    
    // Start simulation (replace with fetchRealDataFromAPI for production)
    updateInterval = setInterval(simulateDataUpdate, 5000);
    
    // Uncomment to use real API:
    // updateInterval = setInterval(fetchRealDataFromAPI, 5000);
    
    // Fade in
    document.body.style.opacity = '0';
    document.body.style.transition = 'opacity 0.5s ease-in-out';
    requestAnimationFrame(() => {
      document.body.style.opacity = '1';
    });
    
    console.log('✅ AquaSync India — Ready!');
    console.log(`📊 Monitoring ${Object.keys(INDIAN_STATES).length} states`);
    console.log('🗺️ Click states on map or list to view details');
  }

  // ========================================
  // START APPLICATION
  // ========================================
  
  // Make selectState available globally for popup buttons
  window.selectStateFromPopup = selectState;
  
  // Wait for DOM and Leaflet to load
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializeApp);
  } else {
    initializeApp();
  }

})();
