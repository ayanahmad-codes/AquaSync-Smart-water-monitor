// script.fix.js
// Robust map + geojson loader + search integration for AquaSync
// Paste this into your project (replace existing client JS). Use Live Server (no file://).

/* ============== Configuration ============== */
const GEOJSON_PATH = 'india_states.geojson'; // ensure file exists at this path
const POLL_INTERVAL_MS = 5000;
const REGION_HISTORY_LENGTH = 20;
const SEARCH_DEBOUNCE = 200;

/* ============== App State ============== */
const App = {
  map: null,
  regionsLayer: null,
  regionsGeo: null,
  regionsById: {},   // id -> {pollution, water, purify, history}
  selectedId: null,
  debug: new URLSearchParams(window.location.search).get('debug') === '1'
};

/* ============== Helpers ============== */
const clamp = (v,a,b) => Math.max(a,Math.min(b,v));
const now = () => Date.now();
const log = (...args) => { if(App.debug) console.log('[AquaSync]', ...args); };
function showBanner(msg, important=false){
  let b = document.getElementById('alertBanner');
  if(!b){ console.warn('alertBanner element not found'); return; }
  const txt = document.getElementById('alertText');
  if(txt) txt.textContent = msg;
  b.classList.remove('hidden');
  if(important) b.style.background = 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)';
}

/* ============== Map Init & GeoJSON Loading ============== */
function initMap(){
  App.map = L.map('map', { center:[22.0,80.0], zoom:5, preferCanvas:true });
  // Base tile layer (Dark CartoDB for premium look)
  const tileUrl = 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png';
  const tileLayer = L.tileLayer(tileUrl, { 
    attribution: '© OpenStreetMap contributors © CARTO',
    subdomains: 'abcd',
    maxZoom: 19
  });

  tileLayer.on('tileerror', (err) => {
    console.error('Tile load error', err);
    // Fallback to OSM
    const osmUrl = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
    L.tileLayer(osmUrl, { attribution: '© OpenStreetMap contributors' }).addTo(App.map);
    showBanner('Using fallback map tiles. Check network for best experience.', false);
  });

  tileLayer.addTo(App.map);
  App.map.attributionControl.setPrefix(false);
  log('Map initialized');
}

async function loadGeoJSON(url = GEOJSON_PATH){
  try {
    log('Fetching GeoJSON:', url);
    const res = await fetch(url);
    if(!res.ok){
      console.error('GeoJSON fetch failed', res.status, res.statusText);
      showBanner(`GeoJSON not found (HTTP ${res.status}). Using fallback circle markers.`, false);
      // fallback to markers
      showFallbackMarkers();
      return;
    }
    const geo = await res.json();
    handleGeoJsonSuccess(geo);
  } catch (err) {
    console.error('Error loading GeoJSON:', err);
    // Detect likely file:// CORS issue
    if(location.protocol === 'file:'){
      showBanner('Running from file:// — please use Live Server or local HTTP server to load GeoJSON (avoid CORS).', true);
    } else {
      showBanner('Failed to load GeoJSON — using fallback circle markers.', false);
    }
    showFallbackMarkers();
  }
}

function handleGeoJsonSuccess(geo){
  App.regionsGeo = geo;
  log('GeoJSON loaded with features:', geo.features?.length ?? 0);

  // Build initial regionsById structure
  geo.features.forEach(f => {
    // Identify an id and a display name; adapt to common property names
    const id = f.properties.state_code || f.properties.ST_CODE || f.properties.id || f.properties.iso || f.properties.NAME_1 || f.properties.STATE || f.properties.ST_NM || f.properties.NAME;
    const name = f.properties.ST_NM || f.properties.NAME_1 || f.properties.NAME || f.properties.STATE || 'Region';
    if(!id) {
      // fallback: generate an id
      f._generatedId = `region-${Math.random().toString(36).slice(2,8)}`;
    }
    const key = id || f._generatedId;
    f._key = key;
    // Seed data: random initial values (or you will replace with real API)
    App.regionsById[key] = {
      name,
      pollution: Math.round(Math.random()*60 + 10),
      water: Math.round(Math.random()*70 + 20),
      purify: Math.round(Math.random()*60 + 10),
      history: []
    };
    for(let i=0;i<12;i++){
      App.regionsById[key].history.push({ t: now() - (12-i)*4000, pollution: App.regionsById[key].pollution });
    }
  });

  // Add GeoJSON layer
  if(App.regionsLayer) App.regionsLayer.remove();
  App.regionsLayer = L.geoJSON(geo, {
    style: styleFeature,
    onEachFeature: onEachFeature
  }).addTo(App.map);

  try {
    App.map.fitBounds(App.regionsLayer.getBounds(), { padding: [20,20] });
  } catch(e){ log('fitBounds failed', e); }

  renderRegionList();
  log('GeoJSON rendered on map');
  
  // Initialize sidebar system (from sidebar-sync.js)
  if (typeof initializeSidebarSystem === 'function') {
    initializeSidebarSystem();
  }
}

/* ============== Styling & Interaction ============== */
function styleFeature(feature){
  const id = feature._key;
  const data = App.regionsById[id] || {};
  const p = data.pollution ?? (feature.properties.pollution ?? 0);
  const fill = p > 70 ? '#ef4444' : p > 40 ? '#f59e0b' : '#10b981';
  return { 
    color: 'rgba(6, 182, 212, 0.3)', 
    weight: 1, 
    fillColor: fill, 
    fillOpacity: 0.5 
  };
}

function onEachFeature(feature, layer){
  const id = feature._key;
  const name = App.regionsById[id]?.name || feature.properties.ST_NM || feature.properties.NAME_1 || 'Region';
  layer.bindTooltip(name, { sticky: true });
  layer.on('click', () => {
    // Use syncSelect if available (from sidebar-sync.js), otherwise fallback to selectRegion
    if (typeof syncSelect === 'function') {
      syncSelect(id);
    } else {
      selectRegion(id);
    }
    // reflect search input if present
    const s = document.getElementById('searchStates') || document.getElementById('searchInput');
    if(s) s.value = name;
  });
  // Hover effect - highlight sidebar card
  layer.on('mouseover', function(e){
    this.setStyle({ weight: 2, color: '#06b6d4', fillOpacity: 0.7 });
    // Highlight corresponding sidebar card
    const card = document.querySelector(`.state-card[data-id="${id}"]`);
    if (card) {
      card.style.background = 'rgba(6, 182, 212, 0.08)';
      card.style.borderColor = 'rgba(6, 182, 212, 0.3)';
    }
  });
  layer.on('mouseout', function(e){
    this.setStyle(styleFeature(feature));
    // Remove highlight from sidebar card
    const card = document.querySelector(`.state-card[data-id="${id}"]`);
    if (card && !card.classList.contains('active')) {
      card.style.background = '';
      card.style.borderColor = '';
    }
  });
}

/* ============== Fallback Markers ============== */
function showFallbackMarkers(){
  const cities = [
    { id:'DL', name:'Delhi', lat:28.7041, lon:77.1025 },
    { id:'MH', name:'Mumbai', lat:19.0760, lon:72.8777 },
    { id:'KA', name:'Bengaluru', lat:12.9716, lon:77.5946 },
    { id:'WB', name:'Kolkata', lat:22.5726, lon:88.3639 },
    { id:'TN', name:'Chennai', lat:13.0827, lon:80.2707 },
    { id:'UP', name:'Lucknow', lat:26.8467, lon:80.9462 },
    { id:'BR', name:'Patna', lat:25.5941, lon:85.1376 },
    { id:'MP', name:'Bhopal', lat:23.2599, lon:77.4126 },
    { id:'GJ', name:'Ahmedabad', lat:23.0225, lon:72.5714 },
    { id:'RJ', name:'Jaipur', lat:26.9124, lon:75.7873 },
    { id:'AP', name:'Amaravati', lat:16.5062, lon:80.6480 },
    { id:'AS', name:'Dispur', lat:26.1433, lon:91.7898 },
    { id:'CT', name:'Raipur', lat:21.2514, lon:81.6296 },
    { id:'GA', name:'Panaji', lat:15.4909, lon:73.8278 },
    { id:'HR', name:'Chandigarh', lat:30.7333, lon:76.7794 },
    { id:'HP', name:'Shimla', lat:31.1048, lon:77.1734 },
    { id:'JH', name:'Ranchi', lat:23.3441, lon:85.3096 },
    { id:'KL', name:'Thiruvananthapuram', lat:8.5241, lon:76.9366 },
    { id:'OD', name:'Bhubaneswar', lat:20.2961, lon:85.8245 },
    { id:'PB', name:'Chandigarh', lat:30.7333, lon:76.7794 },
    { id:'SK', name:'Gangtok', lat:27.3314, lon:88.6138 },
    { id:'TG', name:'Hyderabad', lat:17.3850, lon:78.4867 },
    { id:'TR', name:'Agartala', lat:23.8315, lon:91.2868 },
    { id:'UT', name:'Dehradun', lat:30.3165, lon:78.0322 },
    { id:'AR', name:'Itanagar', lat:27.0844, lon:93.6053 },
    { id:'MN', name:'Imphal', lat:24.8170, lon:93.9368 },
    { id:'ML', name:'Shillong', lat:25.5788, lon:91.8933 },
    { id:'MZ', name:'Aizawl', lat:23.7271, lon:92.7176 },
    { id:'NL', name:'Kohima', lat:25.6747, lon:94.1086 },
    { id:'JK', name:'Srinagar', lat:34.0837, lon:74.7973 },
    { id:'LA', name:'Leh', lat:34.1526, lon:77.5771 }
  ];
  // seed regionsById if empty
  cities.forEach(c => {
    App.regionsById[c.id] = App.regionsById[c.id] || {
      name: c.name,
      pollution: Math.round(Math.random()*50 + 20),
      water: Math.round(Math.random()*60 + 30),
      purify: Math.round(Math.random()*60 + 10),
      history: Array.from({length:12}, () => ({t: now()-Math.random()*60000, pollution: Math.round(Math.random()*60 + 20)}))
    };
    // Create circle markers with color coding
    const color = getMarkerColor(App.regionsById[c.id].pollution);
    const marker = L.circleMarker([c.lat, c.lon], {
      radius: 8,
      fillColor: color,
      color: 'rgba(6, 182, 212, 0.5)',
      weight: 2,
      opacity: 1,
      fillOpacity: 0.7
    }).addTo(App.map);
    
    marker.bindPopup(`
      <div style="font-family: Inter, sans-serif; min-width: 180px;">
        <h3 style="margin: 0 0 8px 0; color: #06b6d4; font-size: 16px;">${c.name}</h3>
        <div style="font-size: 12px; color: #cbd5e1;">
          <div style="margin: 4px 0;">Pollution: <strong>${App.regionsById[c.id].pollution}%</strong></div>
          <div style="margin: 4px 0;">Water: <strong>${App.regionsById[c.id].water}%</strong></div>
          <button onclick="window.selectRegion('${c.id}')" style="margin-top: 8px; padding: 6px 12px; background: #06b6d4; color: white; border: none; border-radius: 6px; cursor: pointer; font-weight: 600; width: 100%;">View Details</button>
        </div>
      </div>
    `);
    
    marker.on('click', () => selectRegion(c.id));
  });
  renderRegionList();
  log('Fallback markers added');
  
  // Initialize sidebar system (from sidebar-sync.js)
  if (typeof initializeSidebarSystem === 'function') {
    initializeSidebarSystem();
  }
}

function getMarkerColor(pollution) {
  if (pollution > 70) return '#ef4444'; // Red
  if (pollution > 40) return '#f59e0b'; // Amber
  return '#10b981'; // Green
}

/* ============== List Rendering & Detail Panel ============== */
function renderRegionList(filter = null){
  const list = document.getElementById('regionList') || document.getElementById('stateList');
  const searchCount = document.getElementById('searchCount');
  if(!list) return;
  list.innerHTML = '';
  const items = Object.entries(App.regionsById).map(([id, d]) => ({ id, name: d.name, pollution: d.pollution }));
  let filtered = items;
  if(filter){
    const q = filter.trim().toLowerCase();
    filtered = items.filter(i => {
      return i.name.toLowerCase().includes(q) || i.id.toLowerCase().includes(q) ||
             (i.name.split(' ').some(p=>p.toLowerCase().startsWith(q)));
    });
  }
  // Update search count badge
  if(searchCount) {
    if(filter && filter.trim()) {
      searchCount.textContent = `${filtered.length} of ${items.length}`;
      searchCount.style.background = 'rgba(6, 182, 212, 0.25)';
    } else {
      searchCount.textContent = `${items.length} states`;
      searchCount.style.background = 'rgba(6, 182, 212, 0.15)';
    }
  }
  
  if(filtered.length === 0){
    const el = document.createElement('div');
    el.className = 'no-results';
    el.innerHTML = `
      <svg width="48" height="48" viewBox="0 0 48 48" fill="none" style="margin: 0 auto 12px; opacity: 0.3;">
        <circle cx="24" cy="24" r="20" stroke="currentColor" stroke-width="2"/>
        <path d="M24 14v12m0 4v4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      </svg>
      <div style="font-size: 15px; font-weight: 600; margin-bottom: 4px;">No states found</div>
      <div style="font-size: 13px;">Try searching by full name or state code</div>
    `;
    el.style.padding = '30px 20px';
    el.style.textAlign = 'center';
    el.style.color = 'var(--text-muted)';
    list.appendChild(el);
    return;
  }
  filtered.forEach(item => {
    const el = document.createElement('li');
    const status = item.pollution > 70 ? 'danger' : item.pollution > 40 ? 'caution' : 'safe';
    const statusLabel = item.pollution > 70 ? 'CRITICAL' : item.pollution > 40 ? 'CAUTION' : 'SAFE';
    
    el.innerHTML = `
      <div class="region-info">
        <div class="region-title">${item.name}</div>
        <div class="region-stat">Pollution: ${item.pollution}%</div>
      </div>
      <span class="region-badge ${status}">${statusLabel}</span>
    `;
    el.onclick = () => {
      // center on map if geo layer exists
      if(App.regionsLayer){
        App.regionsLayer.eachLayer(layer => {
          if(layer.feature._key === item.id){
            App.map.fitBounds(layer.getBounds(), { maxZoom:8, padding:[20,20] });
            flashLayer(layer);
          }
        });
      }
      selectRegion(item.id);
    };
    list.appendChild(el);
  });
}

/* Flash polygon or marker when selected / matched */
function flashLayer(layer){
  if(!layer) return;
  const orig = layer.options.fillColor;
  layer.setStyle({ weight:3, color:'#06b6d4', fillOpacity:0.9 });
  setTimeout(()=> layer.setStyle(styleFeature(layer.feature)), 700);
}

/* ============== Selection & Detail Rendering ============== */
function selectRegion(id){
  App.selectedId = id;
  const data = App.regionsById[id];
  if(!data){
    console.warn('selectRegion: data not found for', id);
    return;
  }
  
  // Update active state in list
  const list = document.getElementById('regionList') || document.getElementById('stateList');
  if(list){
    Array.from(list.children).forEach(li => li.classList.remove('active'));
    Array.from(list.children).forEach(li => {
      if(li.textContent.includes(data.name)) li.classList.add('active');
    });
  }
  
  // set detail fields if present
  const nameEl = document.getElementById('regionName') || document.getElementById('detailTitle');
  const pEl = document.getElementById('pollutionVal') || document.getElementById('pollutionValue');
  const wEl = document.getElementById('waterVal') || document.getElementById('waterValue');
  const puEl = document.getElementById('purifyVal') || document.getElementById('purifyValue');
  const bar = document.getElementById('purifyBar') || document.querySelector('.progress-fill');
  const statusBadge = document.getElementById('statusBadge') || document.querySelector('.status-badge');

  if(nameEl) nameEl.textContent = data.name || id;
  if(pEl) pEl.textContent = data.pollution + '%';
  if(wEl) wEl.textContent = data.water + '%';
  if(puEl) puEl.textContent = data.purify + '%';
  if(bar) bar.style.width = (data.purify ?? 0) + '%';
  
  // Update status badge
  if(statusBadge){
    const status = data.pollution > 70 ? 'CRITICAL' : data.pollution > 40 ? 'CAUTION' : 'SAFE';
    const statusClass = data.pollution > 70 ? 'status-danger' : data.pollution > 40 ? 'status-caution' : 'status-safe';
    statusBadge.textContent = status;
    statusBadge.className = 'status-badge ' + statusClass;
  }
  
  renderSparkline(data.history || []);
  
  // show detail panel
  const detail = document.getElementById('detailPanel');
  if(detail) {
    detail.style.display = 'flex';
    detail.classList.add('active');
  }
  
  // update map highlight for this region
  if(App.regionsLayer){
    App.regionsLayer.eachLayer(layer => {
      if(layer.feature._key === id) flashLayer(layer);
    });
  }
  
  log('Selected region:', id, data.name);
}

// Make selectRegion globally accessible for popup buttons
window.selectRegion = selectRegion;

/* ============== Sparkline ============== */
function renderSparkline(history){
  const svg = document.getElementById('spark') || document.getElementById('sparkline');
  if(!svg) return;
  while(svg.firstChild) svg.removeChild(svg.firstChild);
  if(!history || history.length === 0) return;
  
  const w = svg.clientWidth || 200;
  const h = svg.clientHeight || 60;
  const pad = 4;
  const vals = history.map(d => d.pollution);
  const maxVal = Math.max(...vals, 100);
  const step = (w - pad*2) / Math.max(1, vals.length - 1);
  const points = vals.map((v,i) => `${pad + i*step},${pad + (1 - (v/maxVal))*(h - pad*2)}`).join(' ');
  
  // Create polyline
  const poly = document.createElementNS('http://www.w3.org/2000/svg','polyline');
  poly.setAttribute('points', points);
  poly.setAttribute('fill', 'none');
  poly.setAttribute('stroke', '#ef4444');
  poly.setAttribute('stroke-width', '2');
  poly.setAttribute('stroke-linecap', 'round');
  poly.setAttribute('stroke-linejoin', 'round');
  svg.appendChild(poly);
  
  // Animate stroke-dashoffset
  const length = poly.getTotalLength();
  poly.style.strokeDasharray = length;
  poly.style.strokeDashoffset = length;
  poly.getBoundingClientRect(); // force reflow
  poly.style.transition = 'stroke-dashoffset 700ms ease-out';
  setTimeout(() => poly.style.strokeDashoffset = '0', 10);
}

/* ============== Simulation / API Hook ============== */
async function fetchAPIAndUpdate(){
  // Replace this URL with your backend aggregator endpoint, if available.
  // Example: '/api/regions'
  // If no API, keep using simulateTick() by default.
  const API_URL = '/api/regions';
  try {
    const res = await fetch(API_URL);
    if(!res.ok) throw new Error('API fetch failed ' + res.status);
    const data = await res.json();
    // Expect format: { "KA": {pollution, water, purify}, ... }
    Object.entries(data).forEach(([id, vals]) => {
      if(!App.regionsById[id]) {
        App.regionsById[id] = { name: vals.name || id, history: [] };
      }
      const r = App.regionsById[id];
      r.pollution = vals.pollution ?? r.pollution;
      r.water = vals.water ?? r.water;
      r.purify = vals.purify ?? r.purify;
      r.history = r.history || [];
      r.history.push({ t: now(), pollution: r.pollution });
      if(r.history.length > REGION_HISTORY_LENGTH) r.history.shift();
    });
    // rerender
    if(App.regionsLayer) App.regionsLayer.eachLayer(layer => layer.setStyle(styleFeature(layer.feature)));
    renderRegionList(getSearchInputValue());
    if(App.selectedId) selectRegion(App.selectedId);
    updateLastUpdated();
  } catch (err) {
    log('fetchAPIAndUpdate failed:', err);
    // fallback to simulation if no API
    simulateTick();
  }
}

function simulateTick(){
  Object.keys(App.regionsById).forEach(id => {
    const r = App.regionsById[id];
    r.pollution = Math.round(clamp(r.pollution + (Math.random()-0.45)*6, 0, 100));
    r.water = Math.round(clamp(r.water + (Math.random()-0.5)*3, 0, 100));
    r.purify = Math.round(clamp(r.purify + (Math.random()-0.5)*4, 0, 100));
    r.history = r.history || [];
    r.history.push({ t: now(), pollution: r.pollution });
    if(r.history.length > REGION_HISTORY_LENGTH) r.history.shift();
  });
  if(App.regionsLayer) App.regionsLayer.eachLayer(layer => layer.setStyle(styleFeature(layer.feature)));
  renderRegionList(getSearchInputValue());
  if(App.selectedId) selectRegion(App.selectedId);
  updateLastUpdated();
  checkAlerts();
}

function updateLastUpdated(){
  const el = document.getElementById('lastUpdated');
  if(el) el.textContent = 'Last updated: ' + new Date().toLocaleTimeString();
}

/* ============== Alerts ============== */
function checkAlerts(){
  const danger = Object.entries(App.regionsById)
    .filter(([id,r]) => (r.pollution > 70) || (r.water < 30));
  if(danger.length){
    const text = `⚠️ ${danger.length} critical regions: ` + danger.slice(0,3).map(([id,r]) => `${r.name} (${r.pollution}%)`).join(' • ');
    showBanner(text, true);
    // optional beep
    try{ playBeep(); } catch(e){}
  } else {
    const b = document.getElementById('alertBanner');
    if(b) b.classList.add('hidden');
  }
}

function playBeep(){
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const o = ctx.createOscillator(); const g = ctx.createGain();
  o.type = 'sine'; o.frequency.value = 520; g.gain.value = 0.02; o.connect(g); g.connect(ctx.destination); o.start();
  setTimeout(()=>{ o.stop(); ctx.close(); }, 150);
}

/* ============== Search System ============== */
let searchTimer = null;
function getSearchInputValue(){
  const s = document.getElementById('searchStates') || document.getElementById('searchInput');
  return s ? s.value.trim() : '';
}
function debounceSearch(fn, delay = SEARCH_DEBOUNCE){
  return (...args) => {
    if(searchTimer) clearTimeout(searchTimer);
    searchTimer = setTimeout(()=> fn(...args), delay);
  };
}
function handleSearchInput(){
  const q = getSearchInputValue();
  if(!q){ renderRegionList(null); return; }
  const norm = q.toLowerCase();
  const matches = Object.entries(App.regionsById).filter(([id,r]) => {
    const name = (r.name || '').toLowerCase();
    return name.includes(norm) || id.toLowerCase().includes(norm) || name.split(' ').some(p=>p.startsWith(norm));
  }).map(([id,r]) => id);
  log('Search', q, 'matches', matches.length);
  if(matches.length === 0){
    // helpful console debug if no matches but data exists
    console.warn('No search matches for', q, 'available regions (first 10):', Object.values(App.regionsById).slice(0,10).map(x=>x.name));
  }
  // Render only matched
  renderRegionList(q);
  // zoom to first match on map
  if(matches.length && App.regionsLayer){
    const fid = matches[0];
    App.regionsLayer.eachLayer(layer => {
      if(layer.feature._key === fid){
        App.map.fitBounds(layer.getBounds(), { maxZoom:8, padding:[20,20] });
        flashLayer(layer);
      }
    });
  }
}
const debouncedSearch = debounceSearch(handleSearchInput, SEARCH_DEBOUNCE);

/* ============== CSV export helper ============== */
function exportCSVForSelected(){
  if(!App.selectedId) return alert('Select a region first');
  const r = App.regionsById[App.selectedId];
  const rows = [['timestamp','pollution','water','purify']];
  (r.history||[]).forEach(h => rows.push([new Date(h.t).toISOString(), h.pollution, r.water, r.purify]));
  const csv = rows.map(r => r.join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); 
  a.href = url; 
  a.download = `${r.name}_${App.selectedId}_history.csv`; 
  document.body.appendChild(a); 
  a.click(); 
  a.remove(); 
  URL.revokeObjectURL(url);
  log('CSV exported for', App.selectedId);
}

/* ============== Init Wiring ============== */
function attachUI(){
  // Enhanced search input with clear button and keyboard shortcuts
  let s = document.getElementById('searchStates') || document.getElementById('searchInput');
  const clearBtn = document.getElementById('clearSearch');
  const searchCount = document.getElementById('searchCount');
  
  if(s){
    // Input event for live search
    s.addEventListener('input', (e) => {
      debouncedSearch();
      // Show/hide clear button
      if(clearBtn) {
        if(e.target.value.trim()) {
          clearBtn.classList.remove('hidden');
        } else {
          clearBtn.classList.add('hidden');
        }
      }
    });
    
    // Escape key to clear search
    s.addEventListener('keydown', (e) => {
      if(e.key === 'Escape') {
        s.value = '';
        if(clearBtn) clearBtn.classList.add('hidden');
        renderRegionList(null);
        if(searchCount) searchCount.textContent = `${Object.keys(App.regionsById).length} states`;
        s.blur();
      }
    });
    
    // Focus effect
    s.addEventListener('focus', () => {
      s.parentElement.classList.add('search-active');
    });
    
    s.addEventListener('blur', () => {
      setTimeout(() => s.parentElement.classList.remove('search-active'), 200);
    });
    
    log('Enhanced search input attached');
  }
  
  // Clear search button
  if(clearBtn && s) {
    clearBtn.addEventListener('click', () => {
      s.value = '';
      clearBtn.classList.add('hidden');
      renderRegionList(null);
      if(searchCount) searchCount.textContent = `${Object.keys(App.regionsById).length} states`;
      s.focus();
      log('Search cleared');
    });
  }

  const dismiss = document.getElementById('dismissAlert') || document.getElementById('alertDismiss');
  if(dismiss) {
    dismiss.addEventListener('click', ()=> {
      const banner = document.getElementById('alertBanner');
      if(banner) banner.classList.add('hidden');
    });
  }

  // Spike and Purify buttons are now handled by sidebar-sync.js
  // (spikeAction and purifyAction functions with better UI feedback)

  const exportBtn = document.getElementById('exportCSV') || document.getElementById('exportStateCSV');
  if(exportBtn) exportBtn.addEventListener('click', exportCSVForSelected);

  const close = document.getElementById('closeDetail');
  if(close) close.addEventListener('click', ()=> {
    const detail = document.getElementById('detailPanel');
    if(detail) {
      detail.style.display = 'none';
      detail.classList.remove('active');
    }
  });
  
  // Theme toggle
  const themeToggle = document.getElementById('themeToggle');
  if(themeToggle){
    themeToggle.addEventListener('click', () => {
      const root = document.documentElement;
      const current = root.getAttribute('data-theme') || 'dark';
      const next = current === 'dark' ? 'light' : 'dark';
      root.setAttribute('data-theme', next);
      localStorage.setItem('theme', next);
      log('Theme switched to', next);
    });
  }
  
  // Load saved theme
  const savedTheme = localStorage.getItem('theme') || 'dark';
  document.documentElement.setAttribute('data-theme', savedTheme);
  
  log('UI event handlers attached');
}

function start(){
  initMap();
  attachUI();
  loadGeoJSON(GEOJSON_PATH);
  // Primary update: use API if exists else simulate
  setInterval(()=> {
    // try API first (uncomment if you have backend), else simulate
    // fetchAPIAndUpdate();
    simulateTick();
  }, POLL_INTERVAL_MS);
  log('App started. Debug:', App.debug);
  
  // Initial alert check
  setTimeout(checkAlerts, 2000);
}

/* ============== Run ============== */
if(document.readyState === 'loading'){
  document.addEventListener('DOMContentLoaded', start);
} else {
  start();
}
