
        const DATA_URL = 'https://script.google.com/macros/s/AKfycbws5DgeYlsHICeW5qR63rgQAoTVvYXlZyAqJmcySDIldcdVNxBh_AkLae4Mwj0EpfCG/exec';
        let allData = [];
	let weatherChartInstance = null;
        let layerGroups = {};
        let mainLayerControl;
        let chartKecamatanInstance, chartKerusakanInstance, chartKonstruksiInstance;
        let heatLayer; //
        let currentTimeFilter = 'all';
	let currentPage = 1;
	const rowsPerPage = 50;
	let isAudioUnlocked = false;
	let fetchInterval;
	let currentStatusFilter = 'all';
	 
	function filterByStatus(statusType) {
            if (currentStatusFilter === statusType) {
                currentStatusFilter = 'all';
            } else {
                currentStatusFilter = statusType;
            }
            updateTileStyles();
            currentPage = 1;
            applyFiltersAndProcess(true);
        }

        function updateTileStyles() {
    const tiles = ['terkaji', 'bantuan', 'tuntas', 'dibantu', 'tidak-dibantu'];
    
    tiles.forEach(type => {
        const el = document.getElementById(`tile-${type}`);
        if (!el) return;

        el.classList.remove('ring-2', 'ring-primary', 'ring-offset-2', 'dark:ring-offset-card-dark', 'opacity-50', 'rk-status-aktif');
        el.setAttribute('aria-pressed', String(currentStatusFilter === type));
        
        if (currentStatusFilter !== 'all') {
            if (currentStatusFilter === type) {
                el.classList.add('rk-status-aktif');
            } else {
                el.classList.add('opacity-50');
            }
        }
    });
}
        
	const checkIsDibantu = (item) => {
    if (!item.bantuan || typeof item.bantuan !== 'object') return false;
    return Object.values(item.bantuan).some(val => parseFloat(val) > 0);
};

const checkIsOnlyTerpal = (item) => {
    if (!item.bantuan || typeof item.bantuan !== 'object') return false;
    let hasTerpal = false;
    let hasOther = false;
    for (const [key, val] of Object.entries(item.bantuan)) {
        if (parseFloat(val) > 0) {
            if (key.toLowerCase().includes('terpal')) {
                hasTerpal = true;
            } else {
                hasOther = true;
            }
        }
    }
    return hasTerpal && !hasOther;
};

        const map = L.map('map', { center: [-8.17, 113.70], zoom: 12, attributionControl: false, zoomControl: false }); //
        /* Peta Leaflet-nya dititipkan ke window supaya modul di ekor berkas
           bisa menjangkaunya. TIDAK memakai nama "map": <div id="map"> sudah
           membuat window.map berisi div itu lewat penamaan elemen otomatis,
           dan menimpanya akan menyembunyikan elemennya dari kode lain. Nama
           yang bertabrakan begitu persis yang membuat penjaga ubin diam-diam
           mengalihkan nol lapisan selama ini. */
        window.rkPeta = map;
        // Pane khusus label supaya selalu berada di atas citra satelit
        map.createPane('labels');
        map.getPane('labels').style.zIndex = 650;

        // ---------------------------------------------------------------
        // BASEMAP - seluruhnya tanpa API key.
        // Carto (basemaps.cartocdn.com) tidak dipakai lagi karena sekarang
        // menuntut API key dan memunculkan watermark di atas ubinnya.
        // ---------------------------------------------------------------
        const ATTR_OSM  = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
        const ATTR_ESRI = 'Citra &copy; <a href="https://www.esri.com/">Esri</a>';

        /* ── Penyedia ubin peta jalan ────────────────────────────────
           OpenStreetMap memblokir permintaan yang tidak membawa Referer,
           dan halaman yang dibuka dari berkas tidak pernah mengirimnya.
           Diukur pada ubin yang sama: tanpa Referer 6.987 byte (ubin
           "Access blocked"), dengan Referer 31.793 byte (ubin asli).

           Jadi dari file:// OSM tidak dipakai sama sekali - bukan dicoba
           dulu lalu dialihkan sesudah ketahuan. Mencoba dulu berarti
           tetap menembaki server yang sudah menolak kita, dan ubin
           blokirnya sempat tergambar sebelum sempat diganti.

           Esri dipilih sebagai penggantinya karena berkas ini memang
           sudah memakainya untuk satelit, label, dan topografi - tidak
           ada ketergantungan baru yang ditambahkan.

           Begitu halaman disajikan lewat http:// atau https://, Referer
           ikut terkirim dan OSM dipakai kembali dengan sendirinya. */
        const RK_DARI_BERKAS = location.protocol === "file:";
        const RK_UBIN_JALAN = RK_DARI_BERKAS
            ? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}'
            : 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
        const RK_ATRIBUSI_JALAN = RK_DARI_BERKAS ? ATTR_ESRI : ATTR_OSM;

        // 1. Peta jalan standar OpenStreetMap
        // Kembali ke OpenStreetMap sesuai pilihan. Perlu diketahui: server
        // ubin OSM bisa memblokir pemakaian yang dianggap melanggar
        // kebijakan mereka, dan jawabannya berstatus 200 - jadi tidak ada
        // galat, hanya ubin bertulisan "Access blocked". Blok itu dideteksi
        // saat halaman dibuka (lihat modul PENJAGA UBIN di ekor berkas) dan
        // lapisannya dialihkan sendiri ke Esri bila perlu.
        const osm = L.tileLayer(RK_UBIN_JALAN, {
            maxZoom: 19, attribution: RK_ATRIBUSI_JALAN
        }).addTo(map);

        // 2. Citra satelit
        const satellite = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
            maxZoom: 19, maxNativeZoom: 19, attribution: ATTR_ESRI
        });

        // 3. Satelit + label nama jalan/tempat
        const labels = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', {
            maxZoom: 19, maxNativeZoom: 19, pane: 'labels', attribution: ATTR_ESRI
        });
        const hybrid = L.layerGroup([satellite, labels]);

        // 4. Topografi - ubin aslinya berhenti di zoom 17, sisanya diperbesar
        // OpenTopoMap juga server sukarelawan dengan kebijakan seketat OSM.
        // Dipindah ke Esri - penyedia yang sudah dipakai untuk citra satelit
        // di atas, jadi tidak menambah ketergantungan baru. Ubin aslinya
        // sampai zoom 19, tidak lagi berhenti di 17.
        const terrain = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}', {
            maxZoom: 19, maxNativeZoom: 19,
            attribution: ATTR_ESRI
        });

        // 5. Mode gelap: OSM yang dibalik warnanya lewat CSS (kelas .peta-gelap).
        // Dipilih daripada basemap gelap siap pakai karena yang gratis umumnya
        // berhenti di zoom 16 lalu buram, padahal di sini peta dipakai sampai
        // zoom rumah per rumah.
        const dark = L.tileLayer(RK_UBIN_JALAN, {
            maxZoom: 19, className: 'peta-gelap', attribution: RK_ATRIBUSI_JALAN
        });

        const baseMaps = {
            "Peta Jalan": osm,
            "Satelit": satellite,
            "Satelit + Label": hybrid,
            "Topografi": terrain,
            "Mode Gelap": dark
        };

        // Kiri-bawah: sudut peta yang tidak bertabrakan dengan kotak pencarian
        // (kanan-atas) maupun atribusi (kanan-bawah).
        const kontrolLayerPeta = L.control.layers(baseMaps, null, { position: 'bottomleft' }).addTo(map);

        // Atribusi wajib ada: syarat pemakaian ubin OpenStreetMap.
        L.control.attribution({ position: 'bottomright', prefix: false }).addTo(map);

        // Kalau pengguna sudah memilih basemap sendiri, tombol tema berhenti
        // memaksa ganti peta.
        // Leaflet ikut memicu 'baselayerchange' saat layer ditambah lewat kode,
        // bukan hanya saat diklik penggunanya. Penanda di bawah membedakan
        // keduanya supaya pergantian otomatis tidak salah dianggap pilihan manual.
        let basemapDipilihManual = false;
        let abaikanGantiBasemap = false;
        map.on('baselayerchange', function () {
            if (!abaikanGantiBasemap) basemapDipilihManual = true;
        });
        const iconTerkaji = L.divIcon({
            html: `<span style="background-color: #DC2626; width: 1.25rem; height: 1.25rem; border-radius: 50%; display: block; border: 2px solid white; box-shadow: 0 0 4px rgba(0,0,0,0.4);"></span>`,
            className: '',
            iconSize: [20, 20],
            iconAnchor: [10, 10]
        });

        const iconSerahTerima = L.divIcon({
            html: `<span style="background-color: #F59E0B; width: 1.25rem; height: 1.25rem; border-radius: 50%; display: block; border: 2px solid white; box-shadow: 0 0 4px rgba(0,0,0,0.4);"></span>`,
            className: '',
            iconSize: [20, 20],
            iconAnchor: [10, 10]
        });

        const iconMonitoring = L.divIcon({
            html: `<span style="background-color: #16A34A; width: 1.25rem; height: 1.25rem; border-radius: 50%; display: block; border: 2px solid white; box-shadow: 0 0 4px rgba(0,0,0,0.4);"></span>`,
            className: '',
            iconSize: [20, 20],
            iconAnchor: [10, 10]
        });

        const dashboardModal = document.getElementById('dashboard-modal');
        const loader = document.getElementById('loader');
        const notification = document.getElementById('notification');
        const statTerkajiEl = document.getElementById('stat-terkaji');
        const statBantuanEl = document.getElementById('stat-bantuan');
        const statMonitoringEl = document.getElementById('stat-monitoring');
	const statDibantuEl = document.getElementById('stat-dibantu');
        const statTidakDibantuEl = document.getElementById('stat-tidak-dibantu');
        const dataTableBody = document.getElementById('data-table-body');
        const sidebar = document.getElementById('sidebar');
        const searchInput = document.getElementById('search-input');
        const searchResults = document.getElementById('search-results');
        const clearSearchBtn = document.getElementById('clear-search-btn');

        searchInput.addEventListener('input', function(e) {
            const query = e.target.value.toLowerCase();
            if(query.length > 0) {
                clearSearchBtn.classList.remove('hidden');
                clearSearchBtn.classList.add('flex');
            } else {
                clearSearchBtn.classList.add('hidden');
                clearSearchBtn.classList.remove('flex');
                searchResults.classList.add('hidden');
                return;
            }
            const matches = allData.filter(item => {
                const nama = (item.nama || '').toLowerCase();
                const desa = (item.desakelurahan || '').toLowerCase();
                const kec = (item.kec || '').toLowerCase();
                const dusun = (item.jalandusun || '').toLowerCase();
                
                return nama.includes(query) || desa.includes(query) || kec.includes(query) || dusun.includes(query);
            });

            displayMatches(matches, query);
        });
        function displayMatches(matches, query) {
            if (matches.length === 0) {
                searchResults.innerHTML = `
                    <div class="p-4 text-sm text-gray-500 dark:text-gray-400 text-center">
                        Tidak ditemukan data untuk "${query}"
                    </div>`;
                searchResults.classList.remove('hidden');
                return;
            }
            const limitedMatches = matches.slice(0, 50);

            const html = limitedMatches.map(item => {
const lokasi = `${item.desakelurahan}, Kec. ${item.kec}`;
            let statusColor = "text-red-500"; 
            const isDibantu = checkIsDibantu(item);
            const isOnlyTerpal = checkIsOnlyTerpal(item);
            
            if(item.linkMonitoring || !isDibantu || isOnlyTerpal) statusColor = "text-green-500";
            else if(item.linkSerahTerima) statusColor = "text-yellow-500";

                return `
                <div onclick="selectSearchResult(${item.idx})" 
                     class="flex items-center gap-3 p-3 border-b border-gray-100 dark:border-gray-800 hover:bg-blue-50 dark:hover:bg-blue-900/30 cursor-pointer transition-colors last:border-none">
                    
                    <div class="flex-shrink-0">
                        <span class="material-symbols-outlined ${statusColor}">location_on</span>
                    </div>
                    
                    <div class="flex-1 min-w-0">
                        <p class="text-sm font-semibold text-gray-800 dark:text-gray-200 truncate">
                            ${item.nama}
                        </p>
                        <p class="text-xs text-gray-500 dark:text-gray-400 truncate">
                            ${item.jalandusun ? item.jalandusun + ', ' : ''} ${lokasi}
                        </p>
                    </div>

                    <div class="text-xs text-gray-400">
                        <span class="material-symbols-outlined text-lg">chevron_right</span>
                    </div>
                </div>
                `;
            }).join('');

            searchResults.innerHTML = html;
            searchResults.classList.remove('hidden');
        }
        function selectSearchResult(idx) {
            const item = allData.find(d => d.idx == idx);
            if (item) {
                map.flyTo([item.lat, item.lng], 18);
                openSidebarWithData(item);
                searchResults.classList.add('hidden');
            }
        }
        clearSearchBtn.addEventListener('click', () => {
            searchInput.value = '';
            searchResults.classList.add('hidden');
            clearSearchBtn.classList.add('hidden');
            clearSearchBtn.classList.remove('flex');
            searchInput.focus();
        });
        document.addEventListener('click', function(e) {
            if (!searchInput.contains(e.target) && !searchResults.contains(e.target)) {
                searchResults.classList.add('hidden');
            }
        });
        document.getElementById('fullscreen-btn').addEventListener('click', () => {
            if (!document.fullscreenElement) {
                document.documentElement.requestFullscreen();
            } else {
                if (document.exitFullscreen) {
                    document.exitFullscreen();
                }
            }
        });

function applyFiltersAndProcess(enableAnimation = false) {
    const dataForStats = getFilteredData(true); 
    const dataForView = getFilteredData(false);
    updateSummaryStats(dataForStats); 
    renderReportCharts(dataForStats, enableAnimation);
    processMapData(dataForView);      
    updateDataTable(dataForView);     
    if (dashboardModal && dashboardModal.style.display === 'flex') {
        updateDashboardCharts(dataForView, enableAnimation);
    }
}

	function zoomToFilteredKecamatan(kecName) {
    if (kecName === 'all') {
        map.flyTo([-8.17, 113.70], 12, { duration: 1.5 });
        return;
    }
    const relevantData = allData.filter(item => item.kec === kecName);
    if (relevantData.length > 0) {
        const latLngs = relevantData.map(d => [d.lat, d.lng]);
        const bounds = L.latLngBounds(latLngs);
        
        map.flyToBounds(bounds, { 
            padding: [50, 50],
            maxZoom: 15,      
            duration: 1.5     
        });
    } else {
        showNotification(`Belum ada data bencana di Kec. ${kecName}`);
    }
}
	
	function unlockAudio() {
            if (!isAudioUnlocked) { 
                const audio = document.getElementById('notification-sound');
                if (audio) {
                    audio.muted = true;
                    audio.play().then(() => {
                        isAudioUnlocked = true;
                        console.log("Audio context unlocked.");
                        audio.pause();
                        audio.currentTime = 0;
                        audio.muted = false;
                        document.removeEventListener('click', unlockAudio);
                        document.removeEventListener('touchstart', unlockAudio);
                    }).catch(error => {
                        console.error("Gagal membuka kunci audio:", error);
                    });
                }
            }
        }

        document.addEventListener('click', unlockAudio);
        document.addEventListener('touchstart', unlockAudio);

function getFilteredData(ignoreTileFilter = false) {
    const startDateVal = document.getElementById('filter-start-date').value;
    const endDateVal = document.getElementById('filter-end-date').value;
    const selectedBencana = document.getElementById('filter-bencana').value;
    const selectedKecamatan = document.getElementById('filter-kecamatan').value;

    let startDate = startDateVal ? new Date(startDateVal) : null;
    if(startDate) startDate.setHours(0,0,0,0);

    let endDate = endDateVal ? new Date(endDateVal) : null;
    if(endDate) endDate.setHours(23,59,59,999); 

    return allData.filter(item => {
        /* Invalid Date itu objek, jadi lolos dari !item.dateObj, dan
           setiap perbandingan dengannya bernilai false - tanpa isNaN
           laporan bertanggal rusak ikut terhitung di SEMUA rentang. */
        if (!item.dateObj || isNaN(item.dateObj)) return false;
        if (startDate && item.dateObj < startDate) return false;
        if (endDate && item.dateObj > endDate) return false;
        if (selectedBencana !== 'all' && item.bencana !== selectedBencana) return false;
        if (selectedKecamatan !== 'all' && item.kec !== selectedKecamatan) return false;
        if (!ignoreTileFilter && currentStatusFilter !== 'all') {
            const isDibantu = checkIsDibantu(item); 
            const isOnlyTerpal = checkIsOnlyTerpal(item);
            
            if (currentStatusFilter === 'terkaji') {
                if (!(isDibantu && !item.linkSerahTerima && !item.linkMonitoring && !isOnlyTerpal)) return false;
            } else if (currentStatusFilter === 'bantuan') {
                if (!(isDibantu && item.linkSerahTerima && !item.linkMonitoring && !isOnlyTerpal)) return false;
            } else if (currentStatusFilter === 'tuntas') {
                if (!((isDibantu && item.linkMonitoring) || !isDibantu || isOnlyTerpal)) return false;
            } else if (currentStatusFilter === 'dibantu') {
                // Cabang ini sebelumnya kosong: angkanya di tile dihitung benar,
                // tapi daftar dan petanya tidak tersaring sama sekali - semua
                // laporan tetap tampil, termasuk yang tidak menerima apa pun.
                if (!isDibantu) return false;
            } else if (currentStatusFilter === 'tidak-dibantu') {
                if (isDibantu) return false;
            }
        }

        return true;
    });
}

function updateSummaryStats(data) {
    const totalTerkaji = data.filter(item => 
        checkIsDibantu(item) && !item.linkSerahTerima && !item.linkMonitoring && !checkIsOnlyTerpal(item)
    ).length;

    const totalBantuan = data.filter(item => 
        checkIsDibantu(item) && item.linkSerahTerima && !item.linkMonitoring && !checkIsOnlyTerpal(item)
    ).length;

    const totalMonitoring = data.filter(item => 
        (checkIsDibantu(item) && item.linkMonitoring) || (!checkIsDibantu(item)) || checkIsOnlyTerpal(item)
    ).length;

    const totalDibantuCount = data.filter(item => checkIsDibantu(item)).length;
    const totalTidakDibantuCount = data.length - totalDibantuCount;

    if (statTerkajiEl) statTerkajiEl.innerText = totalTerkaji.toLocaleString('id-ID');
    if (statBantuanEl) statBantuanEl.innerText = totalBantuan.toLocaleString('id-ID');
    if (statMonitoringEl) statMonitoringEl.innerText = totalMonitoring.toLocaleString('id-ID');
    if (statDibantuEl) statDibantuEl.innerText = totalDibantuCount.toLocaleString('id-ID');
    if (statTidakDibantuEl) statTidakDibantuEl.innerText = totalTidakDibantuCount.toLocaleString('id-ID');
}

function resetAllFilters() {
    currentStatusFilter = 'all';
    updateTileStyles();
    currentPage = 1;
    applyFiltersAndProcess(true);
    populateFilterOptions();

    map.flyTo([-8.17, 113.70], 12, { duration: 1.5 });
}

function processMapData(data) {
    if (mainLayerControl) mainLayerControl.remove();
    Object.values(layerGroups).forEach(lg => lg.clearLayers());

data.forEach(item => {
        const bencana = item.bencana || "Tidak Terkategori";
        let chosenIcon; 
        const isDibantu = checkIsDibantu(item);
        const isOnlyTerpal = checkIsOnlyTerpal(item);

        if (item.linkMonitoring || !isDibantu || isOnlyTerpal) {
            chosenIcon = iconMonitoring; 
        } else if (item.linkSerahTerima) {
            chosenIcon = iconSerahTerima; 
        } else {
            chosenIcon = iconTerkaji; 
        }
        const now = new Date();
        const itemDate = item.dateObj;
        let isNew = false;
        if (itemDate) {
            const diffHours = (now - itemDate) / (1000 * 60 * 60);
            isNew = diffHours <= 24;
        }
        const marker = L.marker([item.lat, item.lng], { icon: chosenIcon });

        if (isNew) {
            marker.on('add', function() {
                const markerElement = this.getElement();
                if (markerElement) markerElement.classList.add('marker-new');
            });
        }

        marker.on('click', () => {
            openSidebarWithData(item);
        });
        if (!layerGroups[bencana]) {
            // Tanpa pengelompokan (cluster): setiap laporan tampil sebagai
            // penandanya sendiri di semua tingkat zoom.
            layerGroups[bencana] = L.featureGroup().addTo(map);
        }

        layerGroups[bencana].addLayer(marker);
    }); 
}
            
	function changePage(direction) {
        currentPage += direction;
        const filteredData = getFilteredData(); 
        updateDataTable(filteredData); 
    }

let isWeatherMode = false;
let lastActiveView = 'dashboard'; 

function toggleWeatherMode() {
    isWeatherMode = !isWeatherMode; 
    const dashboardView = document.getElementById('dashboard-view');
    const reportsView = document.getElementById('reports-view');
    const weatherFocusView = document.getElementById('weather-focus-view');
    const navPill = document.getElementById('nav-pill');
    const navDashboard = document.getElementById('nav-dashboard');
    const navReports = document.getElementById('nav-reports');
    const floatBtn = document.getElementById('open-form-btn'); 
    const mainArea = document.querySelector('main'); 
    const contentScroller = document.getElementById('main-scroller');
    const animVisible = ['opacity-100', 'scale-100'];
    const animHidden = ['opacity-0', 'scale-95'];
    
    const textActive = ['text-primary', 'hover:text-primary', 'dark:hover:text-primary'];
    const textInactive = ['text-gray-500', 'dark:text-gray-400', 'hover:text-gray-900', 'dark:hover:text-gray-100'];

    if (isWeatherMode) {
        if (reportsView && !reportsView.classList.contains('hidden')) {
            lastActiveView = 'reports';
        } else {
            lastActiveView = 'dashboard';
        }
        if (dashboardView && !dashboardView.classList.contains('hidden')) {
            dashboardView.classList.remove(...animVisible);
            dashboardView.classList.add(...animHidden);
        }
        if (reportsView && !reportsView.classList.contains('hidden')) {
            reportsView.classList.remove(...animVisible);
            reportsView.classList.add(...animHidden);
        }
        if (floatBtn) {
            floatBtn.classList.remove('opacity-100', 'scale-100');
            floatBtn.classList.add('opacity-0', 'scale-0'); 
        }
        if (navPill) navPill.classList.add('hidden');
        if (navDashboard) {
            navDashboard.classList.remove(...textActive);
            navDashboard.classList.add(...textInactive);
        }
        if (navReports) {
            navReports.classList.remove(...textActive);
            navReports.classList.add(...textInactive);
        }
        setTimeout(() => {
            if(dashboardView) dashboardView.classList.add('hidden');
            if(reportsView) reportsView.classList.add('hidden');
            if(floatBtn) floatBtn.classList.add('hidden');
            if (contentScroller) {
                contentScroller.style.overflowY = 'auto'; 
                contentScroller.style.height = '';        
                contentScroller.style.maxHeight = '';     
            }

            if (weatherFocusView) {
                weatherFocusView.classList.remove('hidden');
                void weatherFocusView.offsetWidth; 
                
                weatherFocusView.classList.remove(...animHidden);
                weatherFocusView.classList.add(...animVisible);
                
                if (window.weatherDataGlobal) {
                    renderBigWeather(window.weatherDataGlobal);
                } else {
                    fetchWeather().then(() => renderBigWeather(window.weatherDataGlobal));
                }
            }
        }, 300);
        
    } else {
        if (weatherFocusView) {
            weatherFocusView.classList.remove(...animVisible);
            weatherFocusView.classList.add(...animHidden);
        }

        setTimeout(() => {
            if (weatherFocusView) {
                weatherFocusView.classList.add('hidden');
            }
            switchView(lastActiveView);
            
            setTimeout(() => {
                if (map) map.invalidateSize();
                if (lastActiveView === 'dashboard') {
                    adjustTableHeight();
                }
            }, 100);
        }, 300);
    }
}

function updateDataTable(data) {
            const tbody = document.getElementById('data-table-body');
            tbody.innerHTML = '';

            if (data.length === 0) {
                tbody.innerHTML = `<tr><td colspan="3" class="px-6 py-4 text-center text-gray-500">Tidak ada data untuk filter ini.</td></tr>`;
                document.getElementById('page-indicator').innerText = '0';
                document.getElementById('prev-page-btn').disabled = true;
                document.getElementById('next-page-btn').disabled = true;
                return;
            }

            const sortedData = [...data].sort((a, b) => {
                if (a.dateObj && b.dateObj) return b.dateObj - a.dateObj;
                else if (a.dateObj) return -1;
                else if (b.dateObj) return 1;
                return 0;
            });

            const totalPages = Math.ceil(sortedData.length / rowsPerPage);
            if (currentPage < 1) currentPage = 1;
            if (currentPage > totalPages) currentPage = totalPages;
            const startIndex = (currentPage - 1) * rowsPerPage;
            const endIndex = startIndex + rowsPerPage;
            const paginatedData = sortedData.slice(startIndex, endIndex);
            paginatedData.forEach(item => {
                let statusText = '', statusClass = '';

const isDibantu = checkIsDibantu(item);
const isOnlyTerpal = checkIsOnlyTerpal(item);

                if (item.linkMonitoring || !isDibantu || isOnlyTerpal) {
                    statusText = 'Tuntas';
                    statusClass = 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300';
                               
                } else if (item.linkSerahTerima) {
                    statusText = 'Tersalurkan';
                    statusClass = 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-300';
                
                } else {
                    statusText = 'Terkaji';
                    statusClass = 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-300';
                }

                const tanggal = item.dateObj ? item.dateObj.toLocaleDateString('id-ID') : (item.tanggalWaktu || 'N/A');

                const row = `
                <tr class="hover:bg-background-light dark:hover:bg-background-dark transition-colors cursor-pointer" onclick='openMarkerByIdx("${item.idx}")'>
                    <td class="px-4 py-4 font-medium">
                        <div class="w-32 sm:w-40 lg:w-48 truncate text-gray-800 dark:text-gray-200" title="${item.nama || 'N/A'}">
                            ${item.nama || 'N/A'}
                        </div>
                        
                        <div class="w-32 sm:w-40 lg:w-48 text-xs text-gray-500 dark:text-gray-400 truncate" title="${item.desakelurahan || ''}">
                            ${item.desakelurahan || '-'}
                        </div>
                    </td>
                    <td class="px-4 py-4 whitespace-nowrap">
                        <span class="px-3 py-1 inline-flex text-xs leading-5 font-semibold rounded-full ${statusClass}">${statusText}</span>
                    </td>
                    <td class="px-4 py-4 whitespace-nowrap text-gray-500 dark:text-gray-400">${tanggal}</td>
                </tr>`;
                tbody.innerHTML += row;
            });

            document.getElementById('page-indicator').innerText = `${currentPage} / ${totalPages}`;
            document.getElementById('prev-page-btn').disabled = currentPage === 1;
            document.getElementById('next-page-btn').disabled = currentPage === totalPages;
        }
        
        function openMarkerByIdx(idx) {
	const item = allData.find(d => d.idx == idx);
	    if (item) {
	    map.flyTo([item.lat, item.lng], 16);
	    openSidebarWithData(item);
	    } else {
	    console.warn("Item dengan idx tidak ditemukan:", idx); 
	    }
	}

        function updateKecamatanFilter() {
            const select = document.getElementById('kecamatan-filter');
            const sortedKecamatan = Array.from(allKecamatan).sort();
            sortedKecamatan.forEach(kec => {
                select.innerHTML += `<option value="${kec}">${kec}</option>`;
            });
        }

let activeDropdown = null;

        let isLoggedIn = false;
        /* Login diperiksa server (lihat blok SESI LOGIN DI SERVER). Tidak ada
           lagi sandi atau hash sandi di kode halaman ini. */
        function muatUlangData() {
            try { lastDataString = ""; } catch (e) {}
            window.__rkTarikPaksa = true;
            if (typeof fetchData === 'function') fetchData();
        }
        function samarkanDataDiMemori() {
            try { if (Array.isArray(window.rkDataAsli) && window.rkSamar) window.rkDataAsli = window.rkSamar.terapkan(window.rkDataAsli); } catch (e) {}
        }
        function tulisGalatLogin(pesan) {
            const err = document.getElementById('login-error');
            if (!err) return;
            err.textContent = pesan;
            err.classList.remove('hidden');
        }
        function setLoginSibuk(sibuk) {
            document.querySelectorAll('#auth-modal button').forEach(function (b) { b.disabled = sibuk; });
            const inp = document.getElementById('login-password');
            if (inp) inp.disabled = sibuk;
            document.documentElement.classList.toggle('rk-login-sibuk', sibuk);
        }
        /* MASUK TANPA SINYAL
           Setelah login berhasil secara online, sidik sandi (PBKDF2, 150.000
           putaran, bergaram acak) disimpan di perangkat ini. Kalau nanti tidak
           ada sinyal, sandi yang sama cukup dicocokkan dengan sidik itu untuk
           membuka kembali sesi 30 hari yang SUDAH diterbitkan server. Perangkat
           yang belum pernah login online tetap tidak bisa masuk. Laporan yang
           dibuat offline masuk antrean dan terkirim (dengan token) saat sinyal ada. */
        const KUNCI_LOKAL = 'rk-kunci-lokal-v1', TANDA_TERKUNCI = 'rk-terkunci';
        const b64 = function (bytes) { return btoa(String.fromCharCode.apply(null, Array.from(bytes))); };
        async function turunkanKunci(pass, garam, iter) {
            const bahan = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveBits']);
            const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: Uint8Array.from(atob(garam), function (c) { return c.charCodeAt(0); }), iterations: iter, hash: 'SHA-256' }, bahan, 256);
            return b64(new Uint8Array(bits));
        }
        async function simpanKunciLokal(pass) {
            try {
                if (!window.crypto || !crypto.subtle) return;
                const garam = b64(crypto.getRandomValues(new Uint8Array(16))), iter = 150000;
                localStorage.setItem(KUNCI_LOKAL, JSON.stringify({ garam: garam, iter: iter, hash: await turunkanKunci(pass, garam, iter) }));
            } catch (e) {}
        }
        async function cocokKunciLokal(pass) {
            try {
                const v = JSON.parse(localStorage.getItem(KUNCI_LOKAL) || 'null');
                if (!v || !window.crypto || !crypto.subtle) return false;
                return (await turunkanKunci(pass, v.garam, v.iter)) === v.hash;
            } catch (e) { return false; }
        }
        const adaKunciLokal = function () { try { return !!localStorage.getItem(KUNCI_LOKAL); } catch (e) { return false; } };

        /* Transisi login -> dasbor: kartu login terangkat & memudar, latarnya
           larut, lalu peta dan panel-panel dasbor masuk bergantian. Pekerjaan
           berat (mengolah data) dikerjakan SEBELUM animasi dimulai supaya
           gerakannya tidak tersendat. */
        function tutupLoginHalus(modal) {
            if (!modal || modal.classList.contains('hidden')) return;
            const kurangiGerak = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            if (kurangiGerak) { modal.classList.add('hidden'); return; }
            clearTimeout(tutupLoginHalus.jam1); clearTimeout(tutupLoginHalus.jam2);
            modal.classList.add('rk-pergi');
            document.documentElement.classList.add('rk-sambut');
            tutupLoginHalus.jam1 = setTimeout(function () { modal.classList.add('hidden'); modal.classList.remove('rk-pergi'); }, 860);
            tutupLoginHalus.jam2 = setTimeout(function () { document.documentElement.classList.remove('rk-sambut'); }, 1700);
        }

        function masukBerhasil(dataSiap) {
            try { localStorage.removeItem(TANDA_TERKUNCI); } catch (e) {}
            isLoggedIn = true;
            /* Katalog material ditarik di latar belakang supaya daftar
               Bantuan di panel detail sudah lengkap saat pertama dibuka -
               tanpa ini isinya cuma material yang terlanjur dikirim. */
            try { if (window.STM && STM.ensureInventory) STM.ensureInventory().catch(function () {}); } catch (e) {}
            const modal = document.getElementById('auth-modal');
            const err = document.getElementById('login-error');
            if (err) err.classList.add('hidden');
            updateAuthUI();
            applyFiltersAndProcess(false);
            if (Array.isArray(dataSiap)) {
                // data lengkap sudah ikut di jawaban login - tidak perlu menarik ulang
                try { lastDataString = ""; } catch (e) {}
                prosesDataLaporan(dataSiap, rkSesi.token());
            } else {
                muatUlangData();
            }
            // dua frame: biarkan hasil olahan tergambar dulu, baru mulai bergerak
            // (rAF tidak berjalan saat tab tidak tampil - cadangan waktu memastikan login tetap tertutup)
            let sudahMulai = false;
            const mulaiTransisi = function () { if (sudahMulai) return; sudahMulai = true; tutupLoginHalus(modal); };
            requestAnimationFrame(function () { requestAnimationFrame(mulaiTransisi); });
            setTimeout(mulaiTransisi, 160);
        }
        async function periksaSesiServer() {
            if (!window.rkSesi || !rkSesi.aktif()) return;
            try {
                const res = await fetch(DATA_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'cekSesi' }) });
                const j = await res.json();
                if (j && j.kode === 'SESI' && typeof rkSesi.habis === 'function') rkSesi.habis();
            } catch (e) { /* offline: tetap pakai sesi tersimpan */ }
        }

        function checkAuth() {
            isLoggedIn = false;
            const authModal = document.getElementById('auth-modal');
            // Sesi 30 hari tersimpan: langsung masuk, kecuali perangkat ini memakai
            // login biometrik (sidik jari/wajah dulu sebelum sesi dipakai).
            if (window.rkSesi && rkSesi.aktif() && !localStorage.getItem('biometric_cred_id') && !localStorage.getItem(TANDA_TERKUNCI)) {
                masukBerhasil();
                periksaSesiServer();
                return;
            }
            if (authModal) {
                authModal.classList.remove('hidden');
            }
            updateAuthUI();
        }

        async function handleLogin() {
            const input = document.getElementById('login-password');
            const pass = input ? input.value : '';
            if (!pass) { tulisGalatLogin('Masukkan kata sandi.'); return; }
            if (handleLogin.sedang) return;
            handleLogin.sedang = true;
            setLoginSibuk(true);
            const masukOffline = async function () {
                if (window.rkSesi && rkSesi.aktif() && adaKunciLokal()) {
                    if (await cocokKunciLokal(pass)) {
                        if (input) input.value = '';
                        masukBerhasil();
                        showNotification('Masuk tanpa sinyal. Laporan baru disimpan di antrean dan terkirim saat sinyal kembali.');
                        return true;
                    }
                    tulisGalatLogin('Kata sandi salah.');
                    return true;
                }
                tulisGalatLogin(navigator.onLine
                    ? 'Server login tidak menjawab. Coba lagi sebentar.'
                    : 'Tidak ada sinyal. Perangkat ini perlu login online sekali dulu sebelum bisa dipakai tanpa sinyal.');
                return true;
            };
            try {
                if (!navigator.onLine) { await masukOffline(); return; }
                const henti = new AbortController();
                const jam = setTimeout(function () { henti.abort(); }, 25000);
                let j;
                try {
                    const res = await fetch(DATA_URL, {
                        method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, signal: henti.signal,
                        body: JSON.stringify({ action: 'login', sandi: pass, sertakanData: true, perangkat: navigator.userAgent.slice(0, 80) })
                    });
                    j = await res.json();
                } finally { clearTimeout(jam); }
                if (!j || j.status !== 'sukses' || !j.token) {
                    const pesan = (j && j.message) || 'Login gagal.';
                    tulisGalatLogin(/tidak dikenali/i.test(pesan) ? 'Server belum mendukung login baru. Deploy ulang GAS GABUNGAN versi terbaru.' : pesan);
                    return;
                }
                rkSesi.simpan(j.token, j.kedaluwarsa);
                if (input) input.value = '';
                masukBerhasil(j.data);
                simpanKunciLokal(pass);
                // tawaran login cepat menunggu transisi ke dasbor selesai
                setTimeout(registerBiometric, 2200);
            } catch (e) {
                // sinyal lemah / server tidak menjawab: coba buka sesi yang tersimpan
                await masukOffline();
            } finally {
                handleLogin.sedang = false;
                setLoginSibuk(false);
            }
        }

        function handleGuestMode(opsi) {
            // opsi.kunci: dikunci (kunci otomatis) - sesi & kunci lokal tetap disimpan
            // supaya bisa dibuka lagi, termasuk tanpa sinyal. Tanpa opsi: keluar penuh.
            const kunciSaja = !!(opsi && opsi.kunci === true);
            const punyaSesi = window.rkSesi && rkSesi.aktif() && !kunciSaja;
            if (kunciSaja) { try { localStorage.setItem(TANDA_TERKUNCI, '1'); } catch (e) {} }
            else { try { localStorage.removeItem(KUNCI_LOKAL); localStorage.removeItem(TANDA_TERKUNCI); } catch (e) {} }
            if (punyaSesi) {
                // cabut token di server; tidak ditunggu supaya keluar terasa instan
                const token = rkSesi.token();
                rkSesi.hapus();
                try { fetch(DATA_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'logout', token: token }) }).catch(function () {}); } catch (e) {}
            }
            const dataLengkap = Array.isArray(window.rkDataAsli) && window.rkDataAsli.length && !window.rkDataAsli[0]._samar;
            isLoggedIn = false;
            document.getElementById('auth-modal').classList.add('hidden');
            document.getElementById('login-error').classList.add('hidden');

            updateAuthUI();
            samarkanDataDiMemori();
            applyFiltersAndProcess(false);
            // data lengkap dibuang dari memori: ambil ulang versi tamu dari server
            if (!kunciSaja && (punyaSesi || dataLengkap)) muatUlangData();
        }

        if (window.rkSesi) rkSesi.habis = function () {
            const tadinyaMasuk = isLoggedIn;
            rkSesi.hapus();
            try { localStorage.removeItem(KUNCI_LOKAL); localStorage.removeItem(TANDA_TERKUNCI); } catch (e) {}
            if (!tadinyaMasuk) return;
            isLoggedIn = false;
            updateAuthUI();
            samarkanDataDiMemori();
            applyFiltersAndProcess(false);
            muatUlangData();
            const modal = document.getElementById('auth-modal');
            if (modal) modal.classList.remove('hidden');
            tulisGalatLogin('Sesi login berakhir. Silakan login lagi.');
        };

	function checkBiometricAvailability() {
            const savedCredentialId = localStorage.getItem('biometric_cred_id');
            const btnBio = document.getElementById('btn-biometric-login');
            
            if (window.PublicKeyCredential && savedCredentialId) {
                btnBio.classList.remove('hidden');
            }
        }

        async function loginWithBiometric() {
            const savedId = localStorage.getItem('biometric_cred_id');
            if (!savedId) return;

            try {
                const binaryId = Uint8Array.from(atob(savedId), c => c.charCodeAt(0));

                const publicKeyCredentialRequestOptions = {
                    challenge: new Uint8Array(32), 
                    allowCredentials: [{
                        id: binaryId,
                        type: 'public-key',
                        transports: ['internal'], 
                    }],
                    userVerification: 'required', 
                    timeout: 60000,
                };

                const assertion = await navigator.credentials.get({
                    publicKey: publicKeyCredentialRequestOptions
                });

                if (assertion) {
                    // Biometrik hanya membuka sesi yang tersimpan di perangkat ini;
                    // izinnya tetap diperiksa server lewat token.
                    if (!window.rkSesi || !rkSesi.aktif()) {
                        tulisGalatLogin('Sesi di perangkat ini sudah berakhir. Masuk dengan kata sandi sekali, setelah itu login cepat bisa dipakai lagi.');
                        return;
                    }
                    masukBerhasil();
                    periksaSesiServer();
                    showNotification("Login Biometrik Berhasil!");
                }
            } catch (err) {
                console.error(err);
                customAlert("Gagal memverifikasi biometrik. Silakan gunakan password manual.", "error");
            }
        }

async function registerBiometric() {
            if (!window.PublicKeyCredential) {
                customAlert("Browser ini tidak mendukung fitur Biometrik/Passkeys.", "warning");
                return;
            }

            if (localStorage.getItem('biometric_cred_id')) return;

            await new Promise(r => setTimeout(r, 500));

            const confirmBio = await customConfirm("Mau aktifkan Login Cepat (Sidik Jari / PIN / Wajah)?", "Login Cepat");
            if (!confirmBio) return;

            try {
                const publicKeyCredentialCreationOptions = {
                    challenge: new Uint8Array(32).map(() => Math.floor(Math.random() * 256)),
                    rp: { 
                        name: "Dashboard BPBD Jember", 
                         // Otomatis deteksi localhost
                    },
                    user: {
                        id: Uint8Array.from("ADMIN_ID", c => c.charCodeAt(0)),
                        name: "admin@bpbd",
                        displayName: "Admin BPBD"
                    },
                    pubKeyCredParams: [
                        { alg: -7, type: "public-key" }, // ES256
                        { alg: -257, type: "public-key" } // RS256
                    ],
                    authenticatorSelection: {
                        userVerification: "preferred", 
                        requireResidentKey: false
                    },
                    timeout: 60000,
                    attestation: "none"
                };

                const credential = await navigator.credentials.create({
                    publicKey: publicKeyCredentialCreationOptions
                });

                const rawId = btoa(String.fromCharCode(...new Uint8Array(credential.rawId)));
                localStorage.setItem('biometric_cred_id', rawId);
                
                customAlert("Perangkat ini sudah terdaftar. Silakan Logout dan coba Login kembali tanpa password.", "success", "Berhasil Didaftarkan");
                
                const btnBio = document.getElementById('btn-biometric-login');
                if(btnBio) btnBio.classList.remove('hidden');
                
            } catch (err) {
                console.error("Gagal Biometrik:", err);
                customAlert("Gagal mendaftarkan biometrik: " + err.message, "error");
            }
        }

        function updateAuthUI() {
    const authIcon = document.getElementById('auth-icon');
    const authBtn = document.getElementById('auth-toggle-btn');
        
    if (!authIcon || !authBtn) return;

    if (isLoggedIn) {
        authIcon.innerText = 'logout';
        authBtn.title = 'Logout Admin';
        authBtn.onclick = function() {
            handleGuestMode(); 
        };
            } else {
        authIcon.innerText = 'login';
        authBtn.title = 'Login Admin';
        authBtn.onclick = function() {
            const authModal = document.getElementById('auth-modal');
            if (authModal) authModal.classList.remove('hidden');
            setTimeout(() => document.getElementById('login-password').focus(), 100);
        };
            }
}

        document.addEventListener('DOMContentLoaded', () => {
            checkAuth(); 
	    checkBiometricAvailability();
            
            const passwordInput = document.getElementById('login-password');
            if(passwordInput) {
                passwordInput.addEventListener('keypress', function(e) {
                    if (e.key === 'Enter') {
                        handleLogin();
                    }
                });
            }
        });

function populateFilterOptions() {
    if (!allData || allData.length === 0) return;
    const uniqueBencana = [...new Set(allData.map(d => d.bencana).filter(x => x))].sort();
    const uniqueKecamatan = [...new Set(allData.map(d => d.kec).filter(x => x))].sort();
    renderCustomOptions('bencana', uniqueBencana, 'Semua Jenis Bencana');
    renderCustomOptions('kecamatan', uniqueKecamatan, 'Semua Kecamatan');
}

document.addEventListener("DOMContentLoaded", function() {
    const configDate = {
        dateFormat: "Y-m-d",     
        altInput: true,          
        altFormat: "j F Y",      
        locale: "id",            
        disableMobile: "true",   
        onChange: function(selectedDates, dateStr, instance) {
            currentPage = 1;
            applyFiltersAndProcess(true);
        }
    };

    const fpStart = flatpickr("#filter-start-date", configDate);
    const fpEnd = flatpickr("#filter-end-date", configDate);
});

function resetAllFilters() {
    const startDateElem = document.querySelector("#filter-start-date");
    const endDateElem = document.querySelector("#filter-end-date");
    
    if(startDateElem && startDateElem._flatpickr) startDateElem._flatpickr.clear();
    if(endDateElem && endDateElem._flatpickr) endDateElem._flatpickr.clear();

    document.getElementById('filter-bencana').value = 'all';
    document.getElementById('filter-kecamatan').value = 'all';
    document.getElementById('label-dropdown-bencana').innerText = 'Semua Jenis Bencana';
    document.getElementById('label-dropdown-kecamatan').innerText = 'Semua Kecamatan';
    
    const searchKecInput = document.getElementById('search-kecamatan-input');
    if(searchKecInput) searchKecInput.value = '';

    currentPage = 1;
    applyFiltersAndProcess(true);
    populateFilterOptions();

    map.flyTo([-8.17, 113.70], 12, { duration: 1.5 });
}

function renderCustomOptions(type, dataArray, defaultLabel) {
    const listContainer = document.getElementById(`list-${type}`);
    const currentVal = document.getElementById(`filter-${type}`).value;
    
    let html = '';

    const isAllActive = currentVal === 'all' ? 'bg-primary/10 text-primary font-semibold' : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800';
    
    html += `
    <div onclick="selectCustomOption('${type}', 'all', '${defaultLabel}')" 
         class="cursor-pointer px-3 py-2 rounded-lg text-sm transition-colors flex items-center justify-between ${isAllActive}">
        <span>${defaultLabel}</span>
        ${currentVal === 'all' ? '<span class="material-symbols-outlined text-sm">check</span>' : ''}
    </div>`;

    dataArray.forEach(item => {
        const isActive = currentVal === item ? 'bg-primary/10 text-primary font-semibold' : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800';
        
        html += `
        <div onclick="selectCustomOption('${type}', '${item}', '${item}')" 
             class="cursor-pointer px-3 py-2 rounded-lg text-sm transition-colors flex items-center justify-between ${isActive} item-option">
            <span>${item}</span>
            ${currentVal === item ? '<span class="material-symbols-outlined text-sm">check</span>' : ''}
        </div>`;
    });

    listContainer.innerHTML = html;
}

function toggleDropdown(type) {
    const menu = document.getElementById(`menu-dropdown-${type}`);
    const arrow = document.getElementById(`arrow-${type}`);
    const btn = document.getElementById(`btn-dropdown-${type}`);

    if (activeDropdown === type) {
        closeAllDropdowns();
    } else {
        closeAllDropdowns(); 
        menu.classList.remove('hidden');
        arrow.style.transform = 'rotate(180deg)';
        btn.classList.add('border-primary', 'ring-2', 'ring-primary/20');
        activeDropdown = type;
        
        if(type === 'kecamatan') {
            const searchInput = document.getElementById('search-kecamatan-input');
            if(searchInput) {
                searchInput.value = '';
                filterKecamatanList(''); 
                searchInput.focus();
            }
        }
    }
}

function closeAllDropdowns() {
    ['bencana', 'kecamatan'].forEach(type => {
        const menu = document.getElementById(`menu-dropdown-${type}`);
        const arrow = document.getElementById(`arrow-${type}`);
        const btn = document.getElementById(`btn-dropdown-${type}`);
        
        if (menu) menu.classList.add('hidden');
        if (arrow) arrow.style.transform = 'rotate(0deg)';
        if (btn) btn.classList.remove('border-primary', 'ring-2', 'ring-primary/20');
    });
    activeDropdown = null;
}

function selectCustomOption(type, value, label) {
    document.getElementById(`filter-${type}`).value = value;    
    document.getElementById(`label-dropdown-${type}`).innerText = label;
    closeAllDropdowns();
    currentPage = 1;
    applyFiltersAndProcess(true);
	
    if (type === 'kecamatan') {
        zoomToFilteredKecamatan(value);
    }

	populateFilterOptions();
}

document.addEventListener('click', function(e) {
    const isClickInside = e.target.closest('.relative.z-10') || e.target.closest('.relative.z-20');
    if (!isClickInside) {
        closeAllDropdowns();
    }
});

const searchKecInput = document.getElementById('search-kecamatan-input');
if(searchKecInput) {
    searchKecInput.addEventListener('input', (e) => {
        filterKecamatanList(e.target.value.toLowerCase());
    });
}

function filterKecamatanList(query) {
    const items = document.querySelectorAll('#list-kecamatan .item-option');
    items.forEach(item => {
        const text = item.innerText.toLowerCase();
        if(text.includes(query)) {
            item.classList.remove('hidden');
        } else {
            item.classList.add('hidden');
        }
    });
}

const filterInputs = ['filter-start-date', 'filter-end-date', 'filter-bencana', 'filter-kecamatan'];
filterInputs.forEach(id => {
    const el = document.getElementById(id);
    if(el) {
        el.addEventListener('change', () => {
            currentPage = 1;
            applyFiltersAndProcess(true);
        });
    }
});

function updateDashboardCharts(data, enableAnimation = false) {    
    const kecamatanCounts = data.reduce((acc, item) => { const kecamatan = item.kecamatan || "N/A"; acc[kecamatan] = (acc[kecamatan] || 0) + 1; return acc; }, {});
    const kecLabels = Object.keys(kecamatanCounts);
    const kecData = Object.values(kecamatanCounts);
    const kerusakanCounts = data.reduce((acc, item) => { const kerusakan = item.kerusakan || "N/A"; acc[kerusakan] = (acc[kerusakan] || 0) + 1; return acc; }, {});
    const colorMap = {
        'Rusak Ringan': 'rgba(75, 192, 192, 0.6)', 
        'Rusak Sedang': 'rgba(255, 206, 86, 0.6)', 
        'Rusak Berat': 'rgba(255, 99, 132, 0.6)', 
        'N/A': 'rgba(201, 203, 207, 0.6)' 
    };
    const desiredOrder = ['Rusak Ringan', 'Rusak Sedang', 'Rusak Berat', 'N/A'];
    const sortedLabels = [];
    const sortedData = [];
    const sortedColors = [];
    desiredOrder.forEach(label => {
        if (kerusakanCounts.hasOwnProperty(label)) {
            sortedLabels.push(label);
            sortedData.push(kerusakanCounts[label]);
            sortedColors.push(colorMap[label] || colorMap['N/A']);
        }
    });

    const konstruksiData = { 'Permanen': {}, 'Semi Permanen': {}, 'Non Permanen': {} };
    const kerusakanTypes = ['Rusak Ringan', 'Rusak Sedang', 'Rusak Berat'];
    for(const k in konstruksiData) { kerusakanTypes.forEach(t => konstruksiData[k][t] = 0); }
    data.forEach(item => { if (konstruksiData[item.konstruksi] && item.kerusakan) { konstruksiData[item.konstruksi][item.kerusakan]++; } });
    const konsLabels = ['Permanen', 'Semi Permanen', 'Non Permanen'];
    const konsDataRingan = [konstruksiData['Permanen']['Rusak Ringan'], konstruksiData['Semi Permanen']['Rusak Ringan'], konstruksiData['Non Permanen']['Rusak Ringan']];
    const konsDataSedang = [konstruksiData['Permanen']['Rusak Sedang'], konstruksiData['Semi Permanen']['Rusak Sedang'], konstruksiData['Non Permanen']['Rusak Sedang']];
    const konsDataBerat = [konstruksiData['Permanen']['Rusak Berat'], konstruksiData['Semi Permanen']['Rusak Berat'], konstruksiData['Non Permanen']['Rusak Berat']];

    if (chartKecamatanInstance) {
        chartKecamatanInstance.data.labels = kecLabels;
        chartKecamatanInstance.data.datasets[0].data = kecData;
        chartKecamatanInstance.update(enableAnimation ? 'default' : 'none');
    } else {
        chartKecamatanInstance = new Chart(document.getElementById('chartKecamatan'), {
            type: 'bar',
            data: { labels: kecLabels, datasets: [{ label: 'Jumlah Kejadian', data: kecData, backgroundColor: 'rgba(54, 162, 235, 0.6)' }] },
            options: { responsive: true, plugins: { legend: { position: 'bottom' } } }
        });
    }

    if (chartKerusakanInstance) {
        chartKerusakanInstance.data.labels = sortedLabels;
        chartKerusakanInstance.data.datasets[0].data = sortedData;
        chartKerusakanInstance.data.datasets[0].backgroundColor = sortedColors;
        chartKerusakanInstance.update(enableAnimation ? 'default' : 'none');
    } else {
        chartKerusakanInstance = new Chart(document.getElementById('chartKerusakan'), {
            type: 'doughnut',
            data: { labels: sortedLabels, datasets: [{ data: sortedData, backgroundColor: sortedColors }] },
            options: { responsive: true, plugins: { legend: { position: 'bottom' } } }
        });
    }

    if (chartKonstruksiInstance) {
        chartKonstruksiInstance.data.labels = konsLabels;
        chartKonstruksiInstance.data.datasets[0].data = konsDataRingan;
        chartKonstruksiInstance.data.datasets[1].data = konsDataSedang;
        chartKonstruksiInstance.data.datasets[2].data = konsDataBerat;
        chartKonstruksiInstance.update(enableAnimation ? 'default' : 'none');
    } else {
        chartKonstruksiInstance = new Chart(document.getElementById('chartKonstruksi'), {
            type: 'bar',
            data: {
                labels: konsLabels,
                datasets: [
                    { label: 'Rusak Ringan', data: konsDataRingan, backgroundColor: 'rgba(75, 192, 192, 0.6)' },
                    { label: 'Rusak Sedang', data: konsDataSedang, backgroundColor: 'rgba(255, 206, 86, 0.6)' },
                    { label: 'Rusak Berat', data: konsDataBerat, backgroundColor: 'rgba(255, 99, 132, 0.6)' }
                ]
            },
            options: { responsive: true, plugins: { legend: { position: 'bottom' } }, scales: { x: { stacked: true }, y: { stacked: true } } }
        });
    }

    const bantuanLabels = [ "Semen", "Batu Bata", "Genteng", "Kalsiboard", "Kayu Balok", "Kayu Usuk", "Kayu Reng", "Besi ø 6 mm", "Besi ø 10 mm", "Terpal 3x4m", "Terpal 5x6m" ];
    const totalBantuan = {};
    bantuanLabels.forEach(label => totalBantuan[label] = 0);
    data.forEach(item => { if (item.bantuan && typeof item.bantuan === 'object') { for (const material in item.bantuan) { if(totalBantuan.hasOwnProperty(material)) { totalBantuan[material] += parseFloat(item.bantuan[material]) || 0; } } } });
    
    const tableContainer = document.getElementById('bantuan-table-container');
    const tableWrapper = tableContainer.querySelector('.bantuan-table-wrapper');
    const tableElement = tableWrapper ? tableWrapper.querySelector('.bantuan-table') : null;
    if (tableElement) {
        let tableContentHTML = '<thead><tr>';
        for (const material in totalBantuan) { tableContentHTML += `<th>${material}</th>`; }
        tableContentHTML += `</tr></thead><tbody><tr>`;
        for (const material in totalBantuan) { tableContentHTML += `<td>${totalBantuan[material]}</td>`; }
        tableContentHTML += `</tr></tbody>`;
        tableElement.innerHTML = tableContentHTML;
    } else {
        console.error("Elemen tabel '.bantuan-table' di dalam '.bantuan-table-wrapper' tidak ditemukan!");
    }
}

        function parseIndonesianDate(dateString) {
            if (!dateString || typeof dateString !== 'string') {
                console.warn('Data tanggal kosong atau bukan string:', dateString);
                return null;
            }

            const bulanMap = {
                "januari": 0, "februari": 1, "maret": 2, "april": 3, "mei": 4, "juni": 5,
                "juli": 6, "agustus": 7, "september": 8, "oktober": 9, "november": 10, "desember": 11
            };

            const trimmedDateString = dateString.trim();
            const parts = trimmedDateString.split(' '); 
            
            if (parts.length < 3) {
                console.warn('Format tanggal salah (bukan "DD NamaBulan YYYY"):', trimmedDateString);
                return null; 
            }

            const day = parseInt(parts[0], 10);
            const monthName = parts[1].toLowerCase();
            const year = parseInt(parts[2], 10);
			
            const month = bulanMap[monthName];

            if (month === undefined) {
                console.warn('Nama bulan tidak dikenali:', parts[1]);
                return null;
            }

            const timeString = parts[3] || '00:00:00';
            const timeParts = timeString.split(':'); 
            const hour = parseInt(timeParts[0] || 0, 10);
            const minute = parseInt(timeParts[1] || 0, 10);
            const second = parseInt(timeParts[2] || 0, 10);

            if (isNaN(day) || isNaN(year) || isNaN(hour) || isNaN(minute) || isNaN(second)) {
                 console.warn('Gagal parse angka tanggal:', trimmedDateString);
                 return null;
            }

            const newDate = new Date(year, month, day, hour, minute, second);

            if (isNaN(newDate.getTime()) || newDate.getFullYear() !== year || newDate.getMonth() !== month || newDate.getDate() !== day) {
                 console.warn('Gagal parse tanggal (angka tidak valid):', trimmedDateString);
                 return null;
            }
            
            return newDate;
        }

/* ==========================================================================
   IKON CUACA BERANIMASI - GAYA RUANG KENDALI
   --------------------------------------------------------------------------
   Tiap ikon disusun dari beberapa lapis yang bergerak sendiri-sendiri:
     matahari  halo berdenyut, dua cincin sinar berputar berlawanan arah,
               orbit titik-titik, inti bergradasi dengan kilap
     bulan     sabit bergradasi dengan kawah, halo, bintang berkelip, meteor
     awan      bentuk kaca bergradasi, sorot tepi, alas berbayang, melayang
     hujan     tetes miring bergiliran, cipratan yang melebar di dasar
     badai     kilat berkedip dua kali, awan ikut menyala, langit berkilau
     kabut     pita kabut bergelombang bergeser dengan kecepatan berbeda
   Warna tidak ditulis di sini: semuanya kelas CSS (blok rk-ikon-cuaca di
   ekor berkas) yang membaca token tema - jadi ikon ikut berganti saat tema
   diganti, tanpa digambar ulang.

   getAnimatedSvg(type, { malam: true }) memberi varian malam untuk "clear"
   dan "partly_cloudy". Pemanggil lama yang hanya mengirim type tetap jalan.

   Setiap panggilan mendapat awalan id sendiri. Gradien dan mask dirujuk
   lewat url(#id); kalau id kembar, Chrome memakai definisi PERTAMA di
   dokumen - dan bila yang pertama itu ada di wadah tersembunyi, gradiennya
   tidak tergambar di ikon mana pun.
   ========================================================================== */
function getAnimatedSvg(type, opsi) {
    opsi = opsi || {};
    getAnimatedSvg.n = (getAnimatedSvg.n || 0) + 1;
    const u = 'rkc' + getAnimatedSvg.n;
    const f = (n) => (Math.round(n * 100) / 100);
    const tunda = (s) => `style="animation-delay:calc(var(--d,0s) + ${s}s)"`;

    let jenis = type;
    if (opsi.malam && type === 'clear') jenis = 'clear_night';
    if (opsi.malam && type === 'partly_cloudy') jenis = 'partly_night';

    const defs = `
    <defs>
        <radialGradient id="${u}-inti" cx="38%" cy="36%" r="72%"><stop offset="0" class="s-m1"/><stop offset=".55" class="s-m2"/><stop offset="1" class="s-m3"/></radialGradient>
        <radialGradient id="${u}-halo"><stop offset="0" class="s-halo" stop-opacity=".6"/><stop offset=".45" class="s-halo" stop-opacity=".2"/><stop offset="1" class="s-halo" stop-opacity="0"/></radialGradient>
        <radialGradient id="${u}-halo-bulan"><stop offset="0" class="s-bh" stop-opacity=".45"/><stop offset=".5" class="s-bh" stop-opacity=".12"/><stop offset="1" class="s-bh" stop-opacity="0"/></radialGradient>
        <radialGradient id="${u}-bulan" cx="32%" cy="38%" r="80%"><stop offset="0" class="s-bl1"/><stop offset="1" class="s-bl2"/></radialGradient>
        <radialGradient id="${u}-kilau"><stop offset="0" class="s-k1" stop-opacity=".9"/><stop offset="1" class="s-k1" stop-opacity="0"/></radialGradient>
        <linearGradient id="${u}-awan" gradientUnits="userSpaceOnUse" x1="0" y1="14" x2="0" y2="47"><stop offset="0" class="s-a1"/><stop offset="1" class="s-a2"/></linearGradient>
        <linearGradient id="${u}-belakang" gradientUnits="userSpaceOnUse" x1="0" y1="14" x2="0" y2="47"><stop offset="0" class="s-b1"/><stop offset="1" class="s-b2"/></linearGradient>
        <linearGradient id="${u}-mendung" gradientUnits="userSpaceOnUse" x1="0" y1="14" x2="0" y2="47"><stop offset="0" class="s-g1"/><stop offset="1" class="s-g2"/></linearGradient>
        <linearGradient id="${u}-badai" gradientUnits="userSpaceOnUse" x1="0" y1="14" x2="0" y2="47"><stop offset="0" class="s-s1"/><stop offset="1" class="s-s2"/></linearGradient>
        <linearGradient id="${u}-hujan" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="8"><stop offset="0" class="s-h" stop-opacity="0"/><stop offset="1" class="s-h"/></linearGradient>
        <linearGradient id="${u}-kilat" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="s-k1"/><stop offset="1" class="s-k2"/></linearGradient>
        <linearGradient id="${u}-ekor" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="10" y2="-6"><stop offset="0" class="s-bintang" stop-opacity="0"/><stop offset="1" class="s-bintang"/></linearGradient>
        <linearGradient id="${u}-pudar-g" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000"/><stop offset=".22" stop-color="#fff"/><stop offset=".78" stop-color="#fff"/><stop offset="1" stop-color="#000"/></linearGradient>
        <mask id="${u}-pudar" maskUnits="userSpaceOnUse" x="-10" y="-10" width="84" height="84"><rect x="2" y="0" width="60" height="64" fill="url(#${u}-pudar-g)"/></mask>
    </defs>`;

    /* ── matahari ── */
    const matahari = (cx, cy, r, redup) => {
        let sinar = '', bola = '';
        for (let i = 0; i < 8; i++) {
            const a = i * Math.PI / 4;
            // sinar panjang dan pendek bergantian, supaya lingkarannya berirama
            const ujung = i % 2 ? 1.72 : 1.95;
            sinar += `<line x1="${f(Math.cos(a) * r * 1.38)}" y1="${f(Math.sin(a) * r * 1.38)}" x2="${f(Math.cos(a) * r * ujung)}" y2="${f(Math.sin(a) * r * ujung)}"/>`;
        }
        // tiga bola cahaya kecil yang mengorbit berlawanan arah dengan sinar
        [0.35, 2.45, 4.3].forEach(function (a, i) {
            bola += `<circle cx="${f(Math.cos(a) * r * 2.18)}" cy="${f(Math.sin(a) * r * 2.18)}" r="${i === 0 ? 1.35 : 0.95}" class="bola-orbit"/>`;
        });
        return `
        <g transform="translate(${cx} ${cy})"${redup ? ' opacity=".72"' : ''}>
            <circle r="${f(r * 2.5)}" fill="url(#${u}-halo)" class="denyut"/>
            <g class="putar sinar">${sinar}</g>
            <g class="putar-balik"><circle r="${f(r * 2.18)}" class="orbit"/>${bola}</g>
            <circle r="${r}" fill="url(#${u}-inti)"/>
            <circle r="${f(r - 0.7)}" class="cincin"/>
            <ellipse cx="${f(-r * .34)}" cy="${f(-r * .4)}" rx="${f(r * .36)}" ry="${f(r * .19)}" transform="rotate(-38 ${f(-r * .34)} ${f(-r * .4)})" class="kilap"/>
        </g>`;
    };

    /* ── bulan sabit ── */
    const bulan = (cx, cy, r) => `
        <g transform="translate(${cx} ${cy})">
            <circle r="${f(r * 2.4)}" fill="url(#${u}-halo-bulan)" class="denyut"/>
            <mask id="${u}-sabit" maskUnits="userSpaceOnUse" x="${f(-r * 2)}" y="${f(-r * 2)}" width="${f(r * 4)}" height="${f(r * 4)}">
                <rect x="${f(-r * 2)}" y="${f(-r * 2)}" width="${f(r * 4)}" height="${f(r * 4)}" fill="#fff"/>
                <circle cx="${f(r * .58)}" cy="${f(-r * .36)}" r="${f(r * .84)}" fill="#000"/>
            </mask>
            <g class="goyang">
                <g mask="url(#${u}-sabit)">
                    <circle r="${r}" fill="url(#${u}-bulan)"/>
                    <circle cx="${f(-r * .5)}" cy="${f(r * .18)}" r="${f(r * .15)}" class="kawah"/>
                    <circle cx="${f(-r * .12)}" cy="${f(r * .58)}" r="${f(r * .1)}" class="kawah"/>
                    <circle cx="${f(-r * .66)}" cy="${f(-r * .28)}" r="${f(r * .07)}" class="kawah"/>
                    <circle r="${f(r - 0.6)}" class="cincin"/>
                </g>
            </g>
        </g>`;

    const bintang = (x, y, s, jeda) => `
        <g transform="translate(${x} ${y}) scale(${s})"><path d="M0 -4 C.5 -1 1 -.5 4 0 C1 .5 .5 1 0 4 C-.5 1 -1 .5 -4 0 C-1 -.5 -.5 -1 0 -4Z" class="bintang kelip" ${tunda(jeda)}/></g>`;
    const titikBintang = (x, y, jeda) => `<circle cx="${x}" cy="${y}" r=".9" class="bintang kelip" ${tunda(jeda)}/>`;
    const meteor = (x, y, jeda) => `
        <g transform="translate(${x} ${y})"><g class="meteor" ${tunda(jeda)}><line x1="0" y1="0" x2="10" y2="-6" stroke="url(#${u}-ekor)" class="ekor"/><circle cx="10" cy="-6" r="1" class="bintang"/></g></g>`;

    /* ── awan kaca ── */
    const awan = (x, y, s, isi, o) => {
        o = o || {};
        return `
        <g transform="translate(${x} ${y}) scale(${s})">
            ${o.bayang ? '<ellipse cx="33.5" cy="52" rx="18" ry="2.4" class="bayang"/>' : ''}
            <g class="${o.gerak || 'apung'}" ${tunda(o.jeda || 0)}>
                <g fill="url(#${u}-${isi})">
                    <circle cx="21" cy="36" r="10"/><circle cx="34" cy="28.5" r="13.5"/><circle cx="46.5" cy="35.5" r="10"/>
                    <rect x="11" y="34" width="45.5" height="12" rx="6"/>
                </g>
                ${o.sorot ? '<path d="M11.6 32.6 A10 10 0 0 1 19.3 26.2 M21.3 23.9 A13.5 13.5 0 0 1 40.75 16.8" class="sorot"/>' : ''}
                <path d="M15 45.4 H52.5" class="alas"/>
                ${o.nyala ? `<ellipse cx="34" cy="34" rx="24" ry="13" fill="url(#${u}-kilau)" class="kilau" ${tunda(0)}/>` : ''}
            </g>
        </g>`;
    };

    /* ── tetes & cipratan ── */
    const hujan = (daftar) => daftar.map(([x, y, jeda]) => `
        <g transform="translate(${x} ${y}) rotate(16)"><line x1="0" y1="0" x2="0" y2="8" stroke="url(#${u}-hujan)" class="tetes" ${tunda(jeda)}/></g>`).join('');
    const ciprat = (daftar) => daftar.map(([x, jeda]) => `
        <ellipse cx="${x}" cy="60" rx="3.2" ry=".9" class="cipratan" ${tunda(jeda)}/>`).join('');

    /* ── pita kabut ── */
    const kabut = (y, dur, op, w) => `
        <path d="M-32 ${y} q8 -2.6 16 0 t16 0 t16 0 t16 0 t16 0 t16 0" class="kabut-garis kabut-gerak" style="animation-duration:${dur}s;animation-delay:var(--d,0s);opacity:${op};stroke-width:${w}"/>`;

    const angin = (y, jeda, pjg) => `
        <g transform="translate(0 ${y})"><line x1="2" y1="0" x2="${2 + pjg}" y2="0" class="angin-garis angin" ${tunda(jeda)}/></g>`;

    const isi = {
        clear: `
            ${matahari(32, 32, 12.5)}
            ${bintang(10, 12, .55, .4).replace(/bintang kelip/, 'bintang kelip hangat')}
            ${bintang(54, 50, .45, 1.6).replace(/bintang kelip/, 'bintang kelip hangat')}
            ${bintang(55, 13, .35, 2.3).replace(/bintang kelip/, 'bintang kelip hangat')}`,

        clear_night: `
            ${bintang(12, 14, .7, 0)}
            ${bintang(52, 48, .55, 1.1)}
            ${bintang(9, 44, .42, 2)}
            ${titikBintang(46, 9, .6)}${titikBintang(57, 30, 1.7)}${titikBintang(20, 55, 2.4)}
            ${meteor(38, 16, 1.5)}
            ${bulan(32, 32, 15)}`,

        partly_cloudy: `
            ${matahari(42, 21, 9.5)}
            ${awan(-5, 7, .95, 'awan', { sorot: true, bayang: true })}`,

        partly_night: `
            ${bintang(13, 11, .55, .3)}
            ${titikBintang(56, 42, 1.2)}${titikBintang(8, 30, 2.1)}
            ${bulan(43, 21, 10)}
            ${awan(-5, 7, .95, 'awan', { sorot: true, bayang: true })}`,

        cloudy: `
            ${awan(13, -8, .72, 'belakang', { gerak: 'geser', jeda: -2 })}
            ${angin(15, 0, 9)}${angin(52, 1.4, 12)}
            ${awan(-3, 5, .95, 'awan', { sorot: true, bayang: true })}`,

        rain: `
            ${awan(14, -9, .68, 'belakang', { gerak: 'geser', jeda: -3 })}
            ${awan(-2, -3, .95, 'mendung', { sorot: true })}
            <g>${hujan([[18, 42, 0], [27, 44, .35], [36, 41, .7], [45, 43, .15], [23, 49, .55], [40, 50, .9]])}</g>
            ${ciprat([[17, .35], [33, .8], [47, .5]])}`,

        storm: `
            <circle cx="34" cy="30" r="30" fill="url(#${u}-kilau)" class="kilau-langit" ${tunda(0)}/>
            ${awan(14, -10, .68, 'badai', { gerak: 'geser', jeda: -1 })}
            ${awan(-2, -4, .95, 'badai', { sorot: true, nyala: true })}
            <path d="M35.5 36 L26 49 H32.8 L28.6 61 L42.6 44.5 H35.6 L39.8 36 Z" class="kilat-cahaya kilat" ${tunda(0)}/>
            <path d="M35.5 36 L26 49 H32.8 L28.6 61 L42.6 44.5 H35.6 L39.8 36 Z" fill="url(#${u}-kilat)" class="kilat" ${tunda(0)}/>
            <g>${hujan([[17, 43, .2], [48, 42, .6], [21, 51, .9], [50, 50, .35]])}</g>`,

        fog: `
            ${matahari(40, 21, 8, true)}
            <g mask="url(#${u}-pudar)">
                ${kabut(27, 9, .55, 2.6)}
                ${kabut(35, 6.5, .9, 3.2)}
                ${kabut(43, 11, .7, 3)}
                ${kabut(51, 7.5, .45, 2.4)}
            </g>
            <circle cx="14" cy="31" r=".9" class="embun angin" ${tunda(.4)}/>
            <circle cx="22" cy="47" r=".8" class="embun angin" ${tunda(1.8)}/>`
    };

    const acak = -(Math.random() * 6).toFixed(2);
    return `<svg viewBox="0 0 64 64" class="rkc rkc-${jenis}" style="--d:${acak}s" role="img" aria-hidden="true">${defs}${isi[jenis] || isi.clear}<\/svg>`;
}

function getWeatherInfo(code) {
  const weatherMap = {
    0: ["clear", "Cerah"],
    1: ["partly_cloudy", "Cerah Berawan"],
    2: ["partly_cloudy", "Berawan"],
    3: ["cloudy", "Mendung"],
    45: ["fog", "Kabut"],
    48: ["fog", "Kabut Tebal"],
    51: ["rain", "Gerimis Ringan"],
    53: ["rain", "Gerimis"],
    55: ["rain", "Gerimis Lebat"],
    61: ["rain", "Hujan Ringan"],
    63: ["rain", "Hujan Sedang"],
    65: ["rain", "Hujan Lebat"],
    80: ["rain", "Hujan Lokal"],
    81: ["rain", "Hujan Deras"],
    82: ["storm", "Hujan Badai"],
    95: ["storm", "Badai Petir"],
    96: ["storm", "Badai Petir Ringan"],
    99: ["storm", "Badai Petir Kuat"],
  };
  return weatherMap[code] || ["clear", "N/A"];
}

function updateWeatherUI(data) {
  try {
    const current = data.current || data.current_weather; 
    const daily = data.daily;
    
    if (!current) return;

    const code = current.weather_code !== undefined ? current.weather_code : current.weathercode;
    const temp = current.temperature_2m !== undefined ? current.temperature_2m : current.temperature;
    const [svgType, description] = getWeatherInfo(code);
    const svgHtml = getAnimatedSvg(svgType, { malam: current.is_day === 0 });
    const iconContainer = document.getElementById('weather-icon');
    
    if (iconContainer) iconContainer.innerHTML = svgHtml;
    
    document.getElementById('weather-temp').innerText = Math.round(temp);
    document.getElementById('weather-desc').innerText = description;
    
    const todayStr = new Date().toLocaleDateString('en-CA'); 
    let todayIndex = daily.time.findIndex(t => t === todayStr);
    if (todayIndex === -1) todayIndex = 3; 

    document.getElementById('weather-range').innerText = 
      `${Math.round(daily.temperature_2m_max[todayIndex])}° / ${Math.round(daily.temperature_2m_min[todayIndex])}°`;

  } catch (e) {
    console.error("Gagal update UI kecil:", e);
  }
}

async function fetchWeather() {
  const lat = -8.17;
  const lon = 113.70;
  const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m,wind_direction_10m,surface_pressure,visibility,is_day,soil_moisture_0_to_1cm,cloud_cover,dew_point_2m&hourly=temperature_2m,weathercode,precipitation_probability,uv_index&daily=weathercode,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_sum&timezone=Asia/Jakarta&past_days=3`;
  const aqiUrl = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}&current=us_aqi,pm2_5&timezone=Asia/Jakarta`;

  try {
    const [weatherRes, aqiRes] = await Promise.all([
        fetch(weatherUrl),
        fetch(aqiUrl)
    ]);

    if (!weatherRes.ok) throw new Error(`Weather API error! status: ${weatherRes.status}`);
    
    const weatherData = await weatherRes.json();
    const aqiData = await aqiRes.ok ? await aqiRes.json() : null;
    
    if (aqiData && aqiData.current) {
        weatherData.aqi = aqiData.current;
    }

    window.weatherDataGlobal = weatherData; 
    
    updateWeatherUI(weatherData); 

    if (document.getElementById('weather-focus-view') && !document.getElementById('weather-focus-view').classList.contains('hidden')) {
        renderBigWeather(weatherData);
    }

  } catch (error) {
    console.error("Gagal mengambil data cuaca/aqi:", error);
  }
}

function renderBigWeather(data) {
    if (!data || !data.daily || !data.current) return;

    // Lembar Cuaca bergaya Ruang Kendali. Angka, ambang, dan sumber datanya
    // sama dengan versi lama; yang berubah hanya cara menggambarnya - semua
    // warna lewat token --rk-*, jadi ikut tema tanpa digambar ulang.
    const current = data.current;
    const daily = data.daily;
    const hourly = data.hourly;
    const todayStr = new Date().toLocaleDateString('en-CA');
    let todayIdx = daily.time.findIndex(t => t === todayStr);
    if (todayIdx === -1) todayIdx = daily.time.length - 1;

    const bulat1 = (n) => Math.round(Number(n || 0) * 10) / 10;
    const fmt = (n) => Number(n).toLocaleString('id-ID');

    // Jam sekarang di data per jam. URL-nya memakai past_days=3, jadi jam
    // yang sama muncul juga 3 hari ke belakang - dicocokkan dengan TANGGAL
    // dan jam sekaligus, bukan jamnya saja.
    const jamKini = new Date().getHours();
    let nowIdx = -1;
    if (hourly && hourly.time) {
        const kunci = todayStr + 'T' + String(jamKini).padStart(2, '0');
        nowIdx = hourly.time.findIndex(t => String(t).indexOf(kunci) === 0);
        if (nowIdx === -1) nowIdx = hourly.time.findIndex(t => new Date(t).getHours() === jamKini);
        if (nowIdx === -1) nowIdx = 0;
    }

    const code = current.weather_code !== undefined ? current.weather_code : current.weathercode;
    const temp = Math.round(current.temperature_2m !== undefined ? current.temperature_2m : current.temperature);
    const [svgType, desc] = getWeatherInfo(code);
    const maxT = Math.round(daily.temperature_2m_max[todayIdx]);
    const minT = Math.round(daily.temperature_2m_min[todayIdx]);
    const dateObj = new Date();
    const dateNice = dateObj.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long' });
    const timeNice = dateObj.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });

    // ---- KEPALA LEMBAR ----------------------------------------------------
    const judul = document.getElementById('rkw-judul');
    if (judul) judul.textContent = 'Jember ' + String(desc).toLowerCase() + ', ' + temp + '°.';
    const sub = document.getElementById('rkw-sub');
    if (sub) sub.textContent = dateNice + ' · diperbarui ' + timeNice + ' WIB · data Open-Meteo, radar RainViewer.';

    // ---- SEKARANG ---------------------------------------------------------
    const heroCont = document.getElementById('weather-hero-card');
    if (heroCont) {
        heroCont.innerHTML = `
            <span class="rkr-no">Sekarang &middot; ${timeNice} WIB</span>
            <div class="rkw-kini">
                <div class="rkw-ikon-besar">${getAnimatedSvg(svgType, { malam: current.is_day === 0 })}</div>
                <div>
                    <div class="rkw-suhu">${temp}<sup>°</sup></div>
                    <div class="rkw-desk">${desc}</div>
                </div>
            </div>
            <div class="rkw-mini">
                <div><s>Tertinggi</s><b>${maxT}°</b></div>
                <div><s>Terendah</s><b>${minT}°</b></div>
                <div><s>Terasa</s><b>${Math.round(current.apparent_temperature)}°</b></div>
            </div>`;
    }

    const timelineCont = document.getElementById('weather-timeline-container');
    if (timelineCont) {
        let html = '';
        for (let i = 0; i < 7; i++) {
            const idx = todayIdx + i;
            if (idx >= daily.time.length) break;
            const dateStr = daily.time[idx];
            const isToday = dateStr === todayStr;
            const [tipe, ket] = getWeatherInfo(daily.weathercode[idx]);
            const dObj = new Date(dateStr);
            const dayName = isToday ? 'Hari ini' : dObj.toLocaleDateString('id-ID', { weekday: 'long' });
            const dateNum = dObj.toLocaleDateString('id-ID', { day: 'numeric' });
            html += `
            <div class="rkw-sehari${isToday ? ' kini' : ''}" data-ket="${dObj.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long' })} — ${ket}, ${Math.round(daily.temperature_2m_min[idx])}°–${Math.round(daily.temperature_2m_max[idx])}°">
                <s>${dayName}</s>
                <b>${dateNum}</b>
                <div class="rkw-ikon">${getAnimatedSvg(tipe)}</div>
                <em>${Math.round(daily.temperature_2m_max[idx])}°</em>
            </div>`;
        }
        timelineCont.innerHTML = html;
    }

    // ---- STATUS RISIKO BENCANA -------------------------------------------
    // Ambang di bawah memakai klasifikasi curah hujan BMKG (sedang 20 mm/hari,
    // lebat 50 mm/hari) dan angka yang lazim dipakai sebagai pemicu longsor.
    // Semua angka sengaja dikumpulkan di satu tempat supaya mudah disesuaikan
    // dengan SOP BPBD Jember.
    // Angka di bawah adalah BAWAAN. Admin bisa menggantinya lewat lembar
    // Pengaturan; yang tersimpan di server dibaca ke window.rkAmbang.risiko.
    const AMBANG_RISIKO = (window.rkAmbang && window.rkAmbang.risiko) || {
        hujanHariIni: { waspada: 20, siaga: 50 },   // mm per hari
        hujanPerJam:  { waspada: 5,  siaga: 10 },   // mm per jam
        hujan3Hari:   { waspada: 50, siaga: 100 },  // mm akumulasi 3 hari
        angin:        { waspada: 25, siaga: 45 },   // km/jam
        tanahJenuh:   0.35                          // m3/m3, menaikkan status 1 tingkat
    };

    const riskCont = document.getElementById('risk-status-container');
    if (riskCont) {
        const angkaHarian = (i) => Number((daily.precipitation_sum && daily.precipitation_sum[i]) || 0);

        const hujanHariIni = angkaHarian(todayIdx);
        const hujanPerJam  = Number(current.precipitation || 0);
        const angin        = Number(current.wind_speed_10m || 0);
        const tanah        = Number(current.soil_moisture_0_to_1cm || 0);

        // Akumulasi 3 hari: dua hari ke belakang + hari ini
        let hujan3Hari = 0;
        for (let i = Math.max(0, todayIdx - 2); i <= todayIdx; i++) hujan3Hari += angkaHarian(i);

        const tingkat = (nilai, ambang) => nilai >= ambang.siaga ? 2 : (nilai >= ambang.waspada ? 1 : 0);
        // Tanah yang sudah jenuh membuat hujan yang sama jadi lebih berbahaya
        const jikaTanahJenuh = (lvl) => (tanah >= AMBANG_RISIKO.tanahJenuh && lvl < 2) ? lvl + 1 : lvl;

        const lvlBanjir = jikaTanahJenuh(Math.max(
            tingkat(hujanHariIni, AMBANG_RISIKO.hujanHariIni),
            tingkat(hujanPerJam, AMBANG_RISIKO.hujanPerJam)
        ));
        const lvlLongsor = jikaTanahJenuh(tingkat(hujan3Hari, AMBANG_RISIKO.hujan3Hari));
        const lvlAngin   = tingkat(angin, AMBANG_RISIKO.angin);

        const LABEL = ['Aman', 'Waspada', 'Siaga'];
        const KELAS = ['aman', 'waspada', 'siaga'];

        const barisRisiko = (ikon, nama, lvl, rincian) => `
            <div class="rkw-resiko ${KELAS[lvl]}">
                <span class="material-symbols-outlined">${ikon}</span>
                <div class="rkw-resiko-teks">
                    <b>${nama}</b>
                    <s>${rincian}</s>
                </div>
                <em>${LABEL[lvl]}</em>
            </div>`;

        const mm = (n) => bulat1(n) + ' mm';

        riskCont.innerHTML =
            barisRisiko('flood', 'Banjir', lvlBanjir,
                `Hujan hari ini ${mm(hujanHariIni)} · saat ini ${mm(hujanPerJam)}/jam`) +
            barisRisiko('landslide', 'Tanah Longsor', lvlLongsor,
                `Akumulasi 3 hari ${mm(hujan3Hari)} · air tanah ${Math.round(tanah * 100)}%`) +
            barisRisiko('storm', 'Cuaca Ekstrem', lvlAngin,
                `Kecepatan angin ${angin.toFixed(1)} km/jam`);
    }

    // ---- TERBIT & TERBENAM: busur perjalanan matahari hari ini ------------
    const sunCont = document.getElementById('sun-cycle-container');
    if (sunCont && daily.sunrise) {
        const tTerbit = new Date(daily.sunrise[todayIdx]);
        const tTerbenam = new Date(daily.sunset[todayIdx]);
        const jam = (d) => d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
        const p = Math.max(0, Math.min(1, (Date.now() - tTerbit) / (tTerbenam - tTerbit)));
        const siang = Date.now() >= tTerbit && Date.now() <= tTerbenam;
        // titik pada busur setengah lingkaran: pusat (60,56), jari-jari 46
        const sudut = Math.PI * (1 - p);
        const x = 60 + 46 * Math.cos(sudut), y = 56 - 46 * Math.sin(sudut);
        const panjang = Math.PI * 46;

        sunCont.innerHTML = `
            <svg viewBox="0 0 120 62" class="rkw-busur" aria-hidden="true">
                <path d="M14 56 A46 46 0 0 1 106 56" fill="none" class="rkw-busur-dasar" stroke-width="2" stroke-dasharray="3 4"/>
                <path d="M14 56 A46 46 0 0 1 106 56" fill="none" class="rkw-busur-isi" stroke-width="2.4" stroke-linecap="round"
                      stroke-dasharray="${(panjang * p).toFixed(1)} ${panjang.toFixed(1)}"/>
                <line x1="4" y1="56" x2="116" y2="56" class="rkw-busur-dasar" stroke-width="1"/>
                ${siang ? `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5" class="rkw-busur-titik"/>` : ''}
            <\/svg>
            <div class="rkw-matahari-angka">
                <div><s>Terbit</s><b>${jam(tTerbit)}</b></div>
                <div class="kanan"><s>Terbenam</s><b>${jam(tTerbenam)}</b></div>
            </div>`;
    }

    // ---- ATMOSFER & HIDROLOGI ---------------------------------------------
    const detailCont = document.getElementById('weather-details-grid');
    const makeItem = (icon, label, value, unit, tanda) => `
        <div class="rkw-sel${tanda ? ' ' + tanda : ''}">
            <s><span class="material-symbols-outlined">${icon}</span>${label}</s>
            <b>${value}${unit ? `<u>${unit}</u>` : ''}</b>
        </div>`;

    if (detailCont) {
        const maxUV = daily.uv_index_max ? Number(daily.uv_index_max[todayIdx] || 0) : 0;
        const rainSum = daily.precipitation_sum ? daily.precipitation_sum[todayIdx] : 0;
        const soilMoist = current.soil_moisture_0_to_1cm ? Math.round(current.soil_moisture_0_to_1cm * 100) : 0;
        const rainProb = (hourly && hourly.precipitation_probability) ? (hourly.precipitation_probability[nowIdx] || 0) : 0;

        detailCont.innerHTML =
            makeItem('air', 'Angin', current.wind_speed_10m, 'km/h') +
            makeItem('explore', 'Arah', `${current.wind_direction_10m}°`) +
            makeItem('compress', 'Tekanan', current.surface_pressure, 'hPa') +
            makeItem('visibility', 'Pandangan', (current.visibility / 1000).toFixed(1), 'km') +
            makeItem('light_mode', 'UV Index', maxUV.toFixed(1), '', maxUV > 6 ? 'tinggi' : '') +
            makeItem('thermostat', 'Terasa', `${Math.round(current.apparent_temperature)}°`) +
            makeItem('rainy', 'Hujan 24 Jam', rainSum, 'mm') +
            makeItem('humidity_percentage', 'Kelembaban', current.relative_humidity_2m, '%') +
            makeItem('grass', 'Air Tanah', soilMoist, '%') +
            makeItem('cloud', 'Awan', current.cloud_cover, '%') +
            makeItem('water_drop', 'Embun', `${Math.round(current.dew_point_2m)}°`) +
            makeItem('umbrella', 'Peluang Hujan', rainProb, '%');

        if (typeof siapkanRadar === 'function') siapkanRadar();
    }

    // ---- KUALITAS UDARA ---------------------------------------------------
    const aqiBox = document.getElementById('weather-aqi-box');
    if (aqiBox && data.aqi) {
        const aqiVal = data.aqi.us_aqi;
        const pm25Val = data.aqi.pm2_5;
        const valueEl = document.getElementById('aqi-value');
        const statusTextEl = document.getElementById('aqi-status-text');
        const statusBgEl = document.getElementById('aqi-status-bg');
        const progressEl = document.getElementById('aqi-progress-circle');
        const pmEl = document.getElementById('pm25-value');

        let status, kelas;
        if (aqiVal <= 50)       { status = "Baik"; kelas = "baik"; }
        else if (aqiVal <= 100) { status = "Sedang"; kelas = "sedang"; }
        else if (aqiVal <= 150) { status = "Tidak Sehat bagi Kelompok Sensitif"; kelas = "sensitif"; }
        else if (aqiVal <= 200) { status = "Tidak Sehat"; kelas = "tidaksehat"; }
        else                    { status = "Berbahaya"; kelas = "bahaya"; }

        aqiBox.dataset.tingkat = kelas;
        if (valueEl) valueEl.innerText = aqiVal;
        if (pmEl) pmEl.innerText = pm25Val;
        if (statusTextEl) statusTextEl.innerText = status;
        if (statusBgEl) statusBgEl.className = 'rkw-status';

        const percentage = Math.min((aqiVal / 300) * 100, 100);
        if (progressEl) {
            setTimeout(() => { progressEl.setAttribute("stroke-dasharray", `${percentage}, 100`); }, 100);
        }
    }

    // ---- TREN 24 JAM: batang peluang hujan + garis suhu ---------------------
    const trenCont = document.getElementById('weatherBigChart');
    if (trenCont && hourly && hourly.time) {
        const titik = [];
        for (let i = 0; i < 24; i++) {
            const idx = nowIdx + i;
            if (idx >= hourly.time.length) break;
            titik.push({
                jam: new Date(hourly.time[idx]).getHours(),
                suhu: Number(hourly.temperature_2m[idx]),
                hujan: Number(hourly.precipitation_probability[idx] || 0)
            });
        }
        if (!titik.length) { trenCont.innerHTML = ''; return; }

        const n = titik.length;
        const sMin = Math.floor(Math.min.apply(null, titik.map(t => t.suhu))) - 1;
        const sMax = Math.ceil(Math.max.apply(null, titik.map(t => t.suhu))) + 1;
        const tinggiSuhu = (s) => (s - sMin) / Math.max(1, sMax - sMin);   // 0..1
        // garis suhu memakai 45%-95% tinggi plot supaya tidak menabrak batang
        const yPersen = (s) => 100 - (45 + tinggiSuhu(s) * 50);
        const xPersen = (i) => (i + 0.5) / n * 100;

        let d = '';
        titik.forEach((t, i) => { d += (i ? ' L' : 'M') + xPersen(i).toFixed(2) + ' ' + yPersen(t.suhu).toFixed(2); });

        const iMaks = titik.reduce((m, t, i) => t.suhu > titik[m].suhu ? i : m, 0);
        const iMin  = titik.reduce((m, t, i) => t.suhu < titik[m].suhu ? i : m, 0);

        const kolom = titik.map((t, i) => `
            <div class="rkw-jam" data-ket="${String(t.jam).padStart(2, '0')}.00 — suhu ${bulat1(t.suhu)}°C · peluang hujan ${t.hujan}%">
                <i style="height:${Math.max(t.hujan ? 2 : 0, t.hujan * 0.4).toFixed(1)}%"></i>
            </div>`).join('');

        const labelSuhu = [0, iMaks, iMin, n - 1].filter((v, i, a) => a.indexOf(v) === i).map(i => `
            <em class="${i === 0 ? 'kini' : ''}" style="left:${xPersen(i).toFixed(2)}%;top:${yPersen(titik[i].suhu).toFixed(2)}%">${Math.round(titik[i].suhu)}°</em>`).join('');

        const labelJam = titik.map((t, i) =>
            `<span>${(i % 3 === 0) ? (i === 0 ? 'Kini' : String(t.jam).padStart(2, '0') + '.00') : ''}</span>`).join('');

        trenCont.innerHTML = `
            <div class="rkw-plot">
                <i class="rkw-kisi" style="bottom:0"></i>
                <i class="rkw-kisi" style="bottom:20%"></i>
                <i class="rkw-kisi" style="bottom:40%"></i>
                <div class="rkw-kolom-jam">${kolom}</div>
                <svg class="rkw-garis" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                    <path d="${d} L${xPersen(n - 1).toFixed(2)} 100 L${xPersen(0).toFixed(2)} 100 Z" class="rkw-garis-isi"/>
                    <path d="${d}" class="rkw-garis-jalur" vector-effect="non-scaling-stroke"/>
                <\/svg>
                <div class="rkw-titik-suhu">${labelSuhu}</div>
            </div>
            <div class="rkw-label-jam">${labelJam}</div>`;
    }
}

let lastDataString = ""; 

function fetchData() {
    const tokenSaatMinta = window.rkSesi ? rkSesi.token() : "";
    /* janjinya dikembalikan supaya penjaga irama bisa menunggu selesainya -
       tanpa itu ia tidak pernah tahu satu tarikan masih berjalan */
    return fetch(DATA_URL)
        .then(r => r.json())
        .then(rawData => prosesDataLaporan(rawData, tokenSaatMinta))
        .catch(error => {
            console.error('Gagal mengambil data:', error);
            if(loader) loader.style.display = 'none';
        });
}

/* Mengolah jawaban data laporan - dari penarikan biasa ATAU dari jawaban login. */
function prosesDataLaporan(rawData, tokenSaatMinta, dariSimpanan) {
            // Jawaban untuk permintaan sebelum login/logout: abaikan, permintaan baru sedang jalan
            if (window.rkSesi && tokenSaatMinta !== rkSesi.token()) return;
            // Minta dengan token tapi dijawab data tamu: token sudah dicabut / kedaluwarsa
            if (tokenSaatMinta && Array.isArray(rawData) && rawData.length && rawData[0]._samar && typeof rkSesi.habis === "function") { rkSesi.habis(); return; }

            // Jawaban server pertama sesudah layar diisi dari simpanan perangkat (lihat
            // TAMPIL SEKETIKA DARI SIMPANAN). Selisihnya masuk selagi halaman tertutup,
            // jadi bukan "laporan baru masuk" - tidak diumumkan, peta tidak diterbangkan.
            const sesudahSimpanan = !dariSimpanan && window.__rkDariSimpanan === true;
            if (sesudahSimpanan) {
                window.__rkDariSimpanan = false;
                if (window.rkSimpananInstan) rkSimpananInstan.selesai();
            }

            if (loader) {
                // Tahan Splash Screen minimal 1.5 detik agar animasinya terlihat estetik
                setTimeout(() => {
                    loader.style.opacity = '0';
                    setTimeout(() => { loader.style.display = 'none'; }, 700); // 700ms adalah waktu transisi pudar
                }, 1500); 
            }

            const currentDataString = JSON.stringify(rawData);
            
            if (currentDataString === lastDataString) {
                return; 
            }

            lastDataString = currentDataString;

            const processedData = rawData.map((item, index) => {
                item.dateObj = parseIndonesianDate(item.tanggalWaktu);
                item.idx = index;
                // Foto serah terima/monitoring dan dokumennya ada di kolom terpisah. Untuk
                // STATUS, tahapnya dianggap sudah berjalan bila salah satunya ada - jadi
                // link* dipakai sebagai penanda, foto* untuk galeri fotonya.
                const adaIsi = v => !!v && v !== '-' && String(v).trim() !== '';
                item.fotoSerahTerima = item.linkSerahTerima || '';
                item.fotoMonitoring = item.linkMonitoring || '';
                if (!adaIsi(item.linkSerahTerima) && adaIsi(item.linkDokSerahTerima)) item.linkSerahTerima = item.linkDokSerahTerima;
                if (!adaIsi(item.linkMonitoring) && adaIsi(item.linkDokMonitoring)) item.linkMonitoring = item.linkDokMonitoring;
                return item;
            });

            if (!dariSimpanan && !sesudahSimpanan && allData.length > 0 && processedData.length > allData.length) {
                const newData = processedData[processedData.length - 1];
                // Dua perilaku ini bisa dimatikan di lembar Pengaturan
                const setelan = window.rkPengaturan ? window.rkPengaturan.semua() : {};
                // Tamu melihat versi yang disamarkan (nama & titik peta)
                const tampilBaru = window.rkSamar ? window.rkSamar.terapkan([newData])[0] : newData;
                if (setelan.terbangOtomatis !== false) map.flyTo([tampilBaru.lat, tampilBaru.lng], 15);
                showNotification(`Laporan baru masuk: ${tampilBaru.nama}`, { lapor: tampilBaru.timestamp });
                const audio = document.getElementById('notification-sound');
                if (audio && setelan.suara !== false) audio.play().catch(e => console.warn(e));
            }
            
            // Data asli disimpan; tamu memakai salinan yang disamarkan (blok DATA PRIBADI DISAMARKAN)
            window.rkDataAsli = processedData;
            allData = window.rkSamar ? window.rkSamar.terapkan(processedData) : processedData;

            populateFilterOptions(); 
            applyFiltersAndProcess(false);
            adjustTableHeight();
            map.invalidateSize(); 
}

        // Jadwal penyembunyian pesan sebelumnya - dibatalkan tiap pesan baru
        // datang, supaya yang lama tidak memotong yang baru di tengah jalan.
        let jamPesanPudar = null, jamPesanSembunyi = null;

        function showNotification(message) {
            clearTimeout(jamPesanPudar);
            clearTimeout(jamPesanSembunyi);
            notification.innerText = message;
            notification.style.display = 'block';
            notification.style.opacity = '1';
            notification.style.top = '6rem'; 
            jamPesanPudar = setTimeout(() => {
                notification.style.opacity = '0';
                notification.style.top = '4rem';
                jamPesanSembunyi = setTimeout(() => { notification.style.display = 'none'; }, 500);
            }, 5000);
        }

	function readFileAsBase64(file) {
            return new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => {
                    const base64Data = reader.result.split(',')[1];
                    resolve({
                        fileName: file.name,
                        fileType: file.type,
                        fileData: base64Data 
                    });
                };
                reader.onerror = (error) => reject(error);
                reader.readAsDataURL(file);
            });
        }

	// --- FUNGSI INTERAKSI REKOMENDASI ---
        function toggleEditRekomendasi() {
            const viewCont = document.getElementById('rekomendasi-view-container');
            const editCont = document.getElementById('rekomendasi-edit-container');
            if (viewCont.classList.contains('hidden')) {
                // Jika sedang terbuka, maka tutup
                viewCont.classList.remove('hidden');
                editCont.classList.add('hidden');
            } else {
                // Jika sedang tertutup, tutup field lain dulu, baru buka rekomendasi
                closeAllInlineEdits(); 
                viewCont.classList.add('hidden');
                editCont.classList.remove('hidden');
            }
        }

	function addRekInput() {
            const wrapper = document.getElementById('rek-input-wrapper');
            const row = document.createElement('div');
            row.className = 'rek-input-row rkd-rek-baris';
            row.innerHTML = `
                <span class="rek-number"></span>
                <input type="text" class="rkd-input" placeholder="Ketik poin rekomendasi...">
                <button onclick="this.parentElement.remove(); updateRekNumbers();" class="rkd-hapus" title="Hapus poin"><span class="material-symbols-outlined">delete</span></button>
            `;
            wrapper.appendChild(row);
            updateRekNumbers();
            row.querySelector('input').focus(); // Otomatis fokus ke input baru
        }

        function updateRekNumbers() {
            // Perbarui nomor urut setelah ada penambahan/penghapusan
            const rows = document.querySelectorAll('#rek-input-wrapper .rek-input-row');
            rows.forEach((row, index) => {
                row.querySelector('.rek-number').innerText = (index + 1) + '.';
            });
        }

        async function saveRekomendasi(idx) {
            const item = allData.find(d => d.idx == idx);
            if(!item) return;

            // Ambil semua input di dalam wrapper, filter yang kosong, lalu gabung dengan "; "
            const inputs = document.querySelectorAll('#rek-input-wrapper input');
            const valuesArray = Array.from(inputs).map(input => input.value.trim()).filter(val => val !== '');
            const newVal = valuesArray.join('; ');

            const btnSave = document.getElementById('btn-save-rekomendasi');
            const originalBtnText = btnSave.innerHTML;
            
            btnSave.disabled = true;
            btnSave.innerHTML = '<span class="material-symbols-outlined text-xs animate-spin">progress_activity</span> Memproses...';

            try {
                const payload = {
                    mode: 'updateText',
                    laporanId: item.timestamp,
                    columnName: 'Rekomendasi', 
                    value: newVal
                };

                await fetch(DATA_URL, {
                    method: 'POST',
                    mode: 'no-cors',
                    body: JSON.stringify(payload),
                    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                });

                item.rekomendasi = newVal;
                showNotification('Berhasil! Rekomendasi tersimpan di Spreadsheet.');
                openSidebarWithData(item); 
                
            } catch (error) {
                console.error('Error saat menyimpan rekomendasi:', error);
                showNotification('Gagal menyimpan ke server!');
                btnSave.disabled = false;
                btnSave.innerHTML = originalBtnText;
            }
        }

	async function updateTanggalKeDatabase(columnName, value, idx) {
            const item = allData.find(d => d.idx == idx);
            if(!item) return;

            showNotification('Menyimpan tanggal...');

            try {
                // Menggunakan rute handleUpdateText yang sudah kamu buat
                const payload = {
                    mode: 'updateText',
                    laporanId: item.timestamp,
                    columnName: columnName,
                    value: value
                };

                const kiriman = await window.OFFLINE.kirimPenting(payload, columnName + ' · ' + (item.nama || 'laporan'));
                showNotification(kiriman.terkirim ? `Berhasil! ${columnName} tersimpan.`
                    : `Tanpa sinyal: ${columnName} disimpan di perangkat ini dan terkirim otomatis saat sinyal kembali.`);
                
                // Update memori lokal web agar tidak perlu refresh penuh
                if (columnName === 'Tanggal Serah Terima') item.tglSerahTerima = value;
                if (columnName === 'Tanggal Monitoring') item.tglMonitoring = value;

            } catch (error) {
                console.error('Error menyimpan tanggal:', error);
                showNotification('Gagal menyimpan tanggal: ' + (error && error.message ? error.message : 'server tidak menjawab.'));
            }
        }

	// 1. FUNGSI UNTUK MENCETAK KOTAK EDIT & LOGO PENSIL
        /* Nomor surat dipakai dengan cara disalin ke surat lain. Dulu harus
           diblok manual dengan tetikus di panel selebar 267 px. */
        window.rkSalinNomor = async function (tombol, teks) {
            if (!tombol) return;
            const semula = tombol.innerHTML;
            const tandai = function (ikon, kelas) {
                tombol.innerHTML = '<span class="material-symbols-outlined">' + ikon + '</span>';
                tombol.classList.add(kelas);
                setTimeout(function () {
                    tombol.innerHTML = semula;
                    tombol.classList.remove(kelas);
                }, 1400);
            };
            try {
                if (navigator.clipboard && window.isSecureContext) {
                    await navigator.clipboard.writeText(teks);
                } else {
                    /* Papan klip modern butuh https. Di http atau peramban lama
                       dipakai cara lama, bukan dibiarkan diam tanpa kabar. */
                    const kotak = document.createElement('textarea');
                    kotak.value = teks;
                    kotak.setAttribute('readonly', '');
                    kotak.style.cssText = 'position:fixed;top:-1000px;opacity:0';
                    document.body.appendChild(kotak);
                    kotak.select();
                    const berhasil = document.execCommand('copy');
                    kotak.remove();
                    if (!berhasil) throw new Error('papan klip menolak');
                }
                tandai('check', 'berhasil');
            } catch (e) {
                tandai('error', 'gagal');
                if (typeof showNotification === 'function') {
                    showNotification('Nomor tidak bisa disalin otomatis. Blok nomornya lalu salin manual.');
                }
            }
        };

        function createEditableField(item, label, value, columnName, objKey, inputType = 'text', options = [], kosongTeks = '') {
            const fieldId = `field-${objKey}-${item.idx}`;
            let inputHtml = '';
            const safeValue = value ? String(value).replace(/"/g, '&quot;') : '';

            // Bentuk kotak isian menurut tipenya
            if (inputType === 'textarea') {
                inputHtml = `<textarea id="input-${fieldId}" class="rkd-input" rows="5">${value || ''}</textarea>`;
            } else if (inputType === 'select') {
                /* Nilai lama yang sudah tidak ada di daftar pilihan tetap
                   ditampilkan apa adanya, bukan diam-diam berganti jadi
                   pilihan pertama ("Angin Kencang" yang jadi "Cuaca Ekstrem",
                   atau desa yang sudah tidak terdaftar di kecamatan itu). */
                const pilihan = options.slice();
                if (value && pilihan.indexOf(value) === -1) pilihan.unshift(value);
                inputHtml = `<select id="input-${fieldId}" class="rkd-input">
                    ${pilihan.map(opt => `<option value="${opt}" ${opt == value ? 'selected' : ''}>${opt}</option>`).join('')}
                </select>`;
            } else if (inputType === 'datetime') {
                let dateVal = '';
                if (item.dateObj && !isNaN(item.dateObj.getTime())) {
                    const d = item.dateObj;
                    const pad = (n) => String(n).padStart(2, '0');
                    dateVal = `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
                }
                inputHtml = `<input type="datetime-local" id="input-${fieldId}" value="${dateVal}" class="rkd-input">`;
            } else if (inputType === 'rupiah' || inputType === 'angka' || inputType === 'koordinat') {
                // Kotak angka: nilai mentah (tanpa "Rp"/titik ribuan) supaya bisa langsung disunting
                const mentah = parseFloat(value);
                const nilaiAngka = isFinite(mentah) ? String(mentah) : '';
                const langkah = inputType === 'koordinat' ? 'any' : '1';
                const minimum = inputType === 'koordinat' ? '' : ' min="0"';
                const contoh = inputType === 'koordinat' ? (objKey === 'lat' ? 'contoh -8.1723' : 'contoh 113.7031') : (inputType === 'rupiah' ? 'dalam rupiah, tanpa titik' : '');
                inputHtml = `<input type="number" inputmode="decimal" step="${langkah}"${minimum} id="input-${fieldId}" value="${nilaiAngka}" placeholder="${contoh}" class="rkd-input">`;
            } else {
                inputHtml = `<input type="text" id="input-${fieldId}" value="${safeValue}" class="rkd-input">`;
            }

            // Tampilan baca: angka diberi format
            let tampil = value || '-';
            const angkaTampil = parseFloat(value);
            if (inputType === 'rupiah') tampil = isFinite(angkaTampil) ? formatRupiah(angkaTampil) : '-';
            else if (inputType === 'koordinat') tampil = isFinite(angkaTampil) ? angkaTampil.toFixed(6) : '-';
            else if (inputType === 'angka') tampil = isFinite(angkaTampil) ? angkaTampil.toLocaleString('id-ID') + (objKey === 'jumlahKeluarga' ? ' jiwa' : '') : '-';

            /* Kolom yang memintanya menulis "Belum ada", bukan tanda hubung:
               tanda hubung tidak bisa dibedakan dari "memang tidak perlu".
               Kolom lain tidak berubah - kosongTeks kosong secara bawaan. */
            if (kosongTeks && (tampil === '-' || tampil === '')) {
                tampil = `<span class="rkd-nilai-kosong">${kosongTeks}</span>`;
            }

            // Pensil per kolom sudah tidak ada: semua kotak dibuka sekaligus lewat
            // tombol "Edit" di kepala Informasi Utama. openInlineEdit() tetap
            // hidup untuk "Edit Bantuan" dan "Edit Personil".

            // Hanya kolom narasi yang mendapat bantuan AI.
            const btnNarasiAI = (objKey === 'pengkajian' && isLoggedIn) ? `
                    <button type="button" id="btnAI-${fieldId}" onclick="susunNarasiLaporan('${item.idx}')" class="rkd-ai">
                        <span class="material-symbols-outlined">magic_button</span> Susun Narasi AI
                    </button>` : '';

            return `
            <div class="rkd-medan">
                <p class="rkd-label">${label}</p>
                <div id="view-${fieldId}" class="rkd-nilai-wadah">
                    <p class="rkd-nilai${inputType === 'textarea' ? ' panjang' : ''}">${tampil}</p>
                </div>
                <div id="edit-${fieldId}" data-kolom="${columnName}" data-objkey="${objKey}" data-tipe="${inputType}" class="hidden rkd-edit">
                    ${btnNarasiAI}
                    ${inputHtml}
                </div>
            </div>
            `;
        }

        // 2. FUNGSI UNTUK MENYIMPAN HASIL EDIT KE DATABASE
        async function saveInlineEdit(idx, columnName, objKey, inputId, type) {
            const item = allData.find(d => d.idx == idx);
            if (!item) return;
            const inputEl = document.getElementById(inputId);
            let newVal = inputEl.value;

            if (type === 'datetime') {
                newVal = newVal.replace('T', ' '); // Format agar mudah dibaca Spreadsheet
            }

            const btnSave = document.getElementById('btn-save-' + inputId);
            const originalText = btnSave.innerHTML;
            btnSave.disabled = true;
            btnSave.innerHTML = '<span class="material-symbols-outlined animate-spin text-[14px]">progress_activity</span>';

            try {
                const payload = {
                    mode: 'updateText',
                    laporanId: item.timestamp,
                    columnName: columnName,
                    value: newVal
                };

                const kiriman = await window.OFFLINE.kirimPenting(payload, columnName + ' · ' + (item.nama || 'laporan'));
                showNotification(kiriman.terkirim ? 'Berhasil! Data diperbarui.'
                    : 'Tanpa sinyal: perubahan disimpan di perangkat ini dan terkirim otomatis saat sinyal kembali.');

                // Update data di memori web
                item[objKey] = newVal;
                if (columnName === 'Timestamp') {
                    item.timestamp = newVal;
                    item.dateObj = parseIndonesianDate(newVal) || new Date(newVal);
                    item.tanggalWaktu = newVal;
                }

                // Render ulang sidebar untuk melihat perubahannya langsung
                openSidebarWithData(item);

            } catch (error) {
                console.error('Error:', error);
                showNotification('Gagal menyimpan perubahan: ' + (error && error.message ? error.message : 'server tidak menjawab.'));
                btnSave.disabled = false;
                btnSave.innerHTML = originalText;
            }
        }

	// --- FUNGSI UNTUK MENUTUP SEMUA INLINE EDIT BERSAMAAN ---
        function closeAllInlineEdits() {
            // 1. Tutup semua field teks biasa
            document.querySelectorAll('[id^="edit-field-"]').forEach(el => el.classList.add('hidden'));
            document.querySelectorAll('[id^="view-field-"]').forEach(el => el.classList.remove('hidden'));
            
            // 2. Tutup edit bantuan
            document.querySelectorAll('div[id^="edit-bantuan-"]').forEach(el => el.classList.add('hidden'));
	    document.querySelectorAll('div[id^="view-bantuan-"]').forEach(el => el.classList.remove('hidden'));
            
            // 3. Tutup edit personil
            document.querySelectorAll('[id^="edit-personil-"]').forEach(el => el.classList.add('hidden'));
            document.querySelectorAll('[id^="view-personil-"]').forEach(el => el.classList.remove('hidden'));
            
            // 4. Tutup edit rekomendasi
            const rekEdit = document.getElementById('rekomendasi-edit-container');
            const rekView = document.getElementById('rekomendasi-view-container');
            if (rekEdit && rekView) {
                rekEdit.classList.add('hidden');
                rekView.classList.remove('hidden');
            }
        }

        // --- FUNGSI BUKA 1 EDIT SAJA ---
        function openInlineEdit(targetEditId, targetViewId) {
            closeAllInlineEdits(); // Sapu bersih / tutup semua dulu
            document.getElementById(targetViewId).classList.add('hidden');
            document.getElementById(targetEditId).classList.remove('hidden'); // Baru buka yang diklik
        }

	// --- FUNGSI UNTUK MENYIMPAN BANTUAN TANPA BUAT BARIS BARU ---
        /* Menyusun pesan setelah bantuan disimpan.
           Menyimpan bantuan berarti stok ikut bergerak, jadi pesannya
           menyebut angka yang berubah - bukan sekadar "berhasil". Kalau
           balasan server tidak terbaca (mis. jaringan lapangan), pesannya
           tetap sopan tapi tidak mengaku tahu yang tidak diketahui. */
        function ringkasPerubahanStok(hasil) {
            if (!hasil || hasil.status !== 'sukses') return 'Bantuan tersimpan.';

            const s = hasil.stok;
            if (!s || s.status !== 'sukses') return 'Bantuan tersimpan. Stok belum sempat disesuaikan.';

            const bagian = [];
            if (s.berubah && s.berubah.length) bagian.push('Stok disesuaikan: ' + s.berubah.join(', '));
            else bagian.push('Bantuan tersimpan, stok tidak berubah.');

            if (s.minus && s.minus.length) bagian.push('⚠️ Stok minus: ' + s.minus.join(', '));
            if (s.takDikenal && s.takDikenal.length) bagian.push('Belum ada di Inventori: ' + s.takDikenal.join(', '));

            return bagian.join(' · ');
        }

        async function saveBantuanData(idx) {
            const item = allData.find(d => d.idx == idx);
            if (!item) return;

            const btnSave = document.getElementById('btn-save-bantuan-' + idx);
            const originalText = btnSave.innerHTML;
            btnSave.disabled = true;
            btnSave.innerHTML = '<span class="material-symbols-outlined animate-spin text-[14px]">progress_activity</span>';

            // Panel edit merender daftar dari gabungMaterial(), jadi baca dari
            // daftar yang sama. Hanya material > 0 yang disimpan; sisanya
            // otomatis terhapus barisnya di sheet "Bantuan_Laporan".
            const bantuanBaru = {};
            for (const key of gabungMaterial(item.bantuan)) {
                const inputEl = document.getElementById(`edit-bantuan-${idx}-${slugBantuan(key)}`);
                if (!inputEl) continue;
                const val = parseFloat(inputEl.value);
                if (!isNaN(val) && val > 0) bantuanBaru[key] = val;
            }
            const localBantuanUpdate = bantuanBaru;

            try {
                // Sengaja TIDAK memakai mode:'no-cors'. Balasan server sekarang
                // membawa rincian pergerakan stok, dan itu perlu disampaikan ke
                // pengguna - menyimpan bantuan berarti memindahkan barang.
                const res = await fetch(DATA_URL, {
                    method: 'POST',
                    redirect: 'follow',
                    body: JSON.stringify({
                        mode: 'updateBantuan',
                        laporanId: item.timestamp,
                        bantuan: bantuanBaru,
                        satuanBantuan: satuanBantuan()
                    }),
                    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                });

                let hasil = null;
                try { hasil = JSON.parse(await res.text()); } catch (e) {}

                showNotification(ringkasPerubahanStok(hasil));
                item.bantuan = localBantuanUpdate;
                openSidebarWithData(item); // Refresh tampilan sidebar

            } catch (error) {
                console.error('Error:', error);
                showNotification('Gagal menyimpan bantuan!');
                btnSave.disabled = false;
                btnSave.innerHTML = originalText;
            }
        }
	
	// =================================================================
        // TARUH FUNGSI CETAK PDF DI SINI (TEPAT DI BAWAH saveRekomendasi)
        // =================================================================
        function formatTanggalLaporan(dateString) {
            if (!dateString) return '-';
            const date = new Date(dateString);
            const bulan = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
            return `${date.getDate()} ${bulan[date.getMonth()]} ${date.getFullYear()}`;
        }

/* ══════════════════════════════════════════════════════════════════
   Menu dokumen. Dibangun dari data laporan yang sedang dibuka, jadi
   tiap baris tahu sendiri: berlaku atau tidak, sudah pernah dibuat
   atau belum, dan nomor suratnya sudah diisi atau belum.
   ══════════════════════════════════════════════════════════════════ */
window.rkMenuCetak = (function () {
  let pop = null, tirai = null, pemicu = null, dataAktif = null;
  const esc = function (v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  const ada = function (v) {
    return v !== undefined && v !== null && String(v).trim() !== '' && String(v).trim() !== '-';
  };

  function tutup() {
    if (!pop) return;
    pop.classList.add('keluar');
    if (tirai) tirai.classList.add('keluar');
    const p = pop, t = tirai;
    pop = null; tirai = null; dataAktif = null;
    setTimeout(function () { if (p) p.remove(); if (t) t.remove(); }, 160);
    document.removeEventListener('keydown', saatTombol, true);
    window.removeEventListener('resize', tutup);
    if (pemicu) { try { pemicu.focus({ preventScroll: true }); } catch (e) {} pemicu = null; }
  }
  function saatTombol(e) { if (e.key === 'Escape') { e.preventDefault(); tutup(); } }

  /* satu baris menu */
  function baris(o) {
    const ikon = '<span class="material-symbols-outlined">' + esc(o.mati ? 'block' : o.ikon) + '</span>';
    const teks = '<span class="rkm-tk"><b>' + esc(o.judul) + '</b>' +
      (o.sub ? '<s class="' + (o.subKelas || '') + '">' + esc(o.sub) + '</s>' : '') + '</span>';
    if (o.mati) return '<div class="rkm-opsi mati">' + ikon + teks + '</div>';
    const ulang = o.aksiUlang
      ? '<button type="button" class="rkm-mini" title="Buat ulang &amp; timpa yang lama" onclick="event.stopPropagation();rkMenuCetak.jalan(this,&quot;' + esc(o.aksiUlang) + '&quot;)">' +
        '<span class="material-symbols-outlined">sync</span></button>'
      : '<span class="rkm-ujung"><span class="material-symbols-outlined">' + esc(o.ujung || 'chevron_right') + '</span></span>';
    /* bukan <button>: di dalamnya ada tombol "buat ulang", dan tombol
       bersarang dibongkar peramban */
    return '<div class="rkm-opsi" role="menuitem" tabindex="0"' +
      ' onclick="rkMenuCetak.jalan(this,&quot;' + esc(o.aksi) + '&quot;)"' +
      ' onkeydown="rkMenuCetak.tik(event,this,&quot;' + esc(o.aksi) + '&quot;)">' +
      ikon + teks + ulang + '</div>';
  }

  function susun(data) {
    /* Berlaku atau tidak, ditentukan dari material yang diterima -
       aturan yang sama dengan tile Register Nomor Surat. */
    let dptTerpal = false, dptLain = false;
    if (data.bantuan && typeof data.bantuan === 'object') {
      Object.keys(data.bantuan).forEach(function (k) {
        if (!(parseFloat(data.bantuan[k]) > 0)) return;
        if (k === 'Terpal 3x4m' || k === 'Terpal 5x6m') dptTerpal = true; else dptLain = true;
      });
    }
    const idx = data.idx;
    const adaLaporan = ada(data.linkLaporan);
    let html = '<div class="rkm-kep"><span class="material-symbols-outlined">assignment</span>Laporan asesmen</div>';
    /* Barisnya tidak langsung mencetak, tapi membuka tingkat kedua:
       laporan ini punya DUA bentuk - PDF yang disusun di perangkat dan
       dokumen Docs yang bisa disunting - dan keduanya harus bisa dipilih
       tanpa salah tekan. */
    html += baris({
      ikon: 'description', judul: 'Laporan JITUPASNA',
      sub: 'Unduh PDF atau buka dokumen Docs',
      aksi: 'tingkat:laporan:' + idx
    });
    html += '<div class="rkm-pisah"></div>' +
      '<div class="rkm-kep"><span class="material-symbols-outlined">local_shipping</span>Dokumen penyaluran</div>';

    /* Perintah Pengiriman Barang - satu tekan menghasilkan TIGA lembar
       (Nota Dinas, Surat Perintah, Lampiran), disusun di perangkat.
       Nomor suratnya dan tanggalnya ditunjukkan lebih dulu: keduanya
       tercetak di lembar 2 dan 3, jadi lebih baik ketahuan kosong di
       sini daripada di kertas. */
    if (!dptLain) {
      html += baris({ judul: 'Perintah Pengiriman Barang', mati: true,
        sub: 'Laporan ini tidak menerima material selain terpal' });
    } else {
      const noKirimKosong = !ada(data.noSuratPengiriman);
      const tglKirimKosong = !ada(data.tglSerahTerima);
      html += baris({
        ikon: 'package_2', judul: 'Perintah Pengiriman Barang',
        sub: noKirimKosong ? 'Nomor surat belum diisi'
           : (tglKirimKosong ? 'Tanggal surat belum diisi' : data.noSuratPengiriman),
        subKelas: (noKirimKosong || tglKirimKosong) ? 'perlu' : 'nomor',
        aksi: 'kirim:' + idx
      });
    }

    /* B.A. Penyerahan Barang - memakai dokumen Serah Terima yang sudah ada */
    if (!dptLain) {
      html += baris({ judul: 'B.A. Penyerahan Barang', mati: true,
        sub: 'Laporan ini tidak menerima material selain terpal' });
    } else {
      const tglKosong = !ada(data.tglSerahTerima);
      const noKosong = !ada(data.noBAPenyerahan);
      html += baris({
        ikon: 'assignment_turned_in', judul: 'B.A. Penyerahan Barang',
        sub: tglKosong ? 'Tanggal serah terima belum diisi'
           : (noKosong ? 'Nomor surat belum diisi' : data.noBAPenyerahan),
        subKelas: (tglKosong || noKosong) ? 'perlu' : 'nomor',
        aksi: 'tingkat:serah:' + idx
      });
    }

    /* B.A. Penyerahan Terpal - satu lembar, disusun di perangkat.
       Tidak bertingkat seperti Laporan JITUPASNA dan B.A. Penyerahan
       Barang: dokumen ini tidak punya pasangan Docs di server. */
    if (!dptTerpal) {
      html += baris({ judul: 'B.A. Penyerahan Terpal', mati: true,
        sub: 'Laporan ini tidak menerima terpal' });
    } else {
      const noTerpalKosong = !ada(data.noBATerpal);
      const tglTerpalKosong = !ada(data.tglSerahTerima);
      html += baris({
        ikon: 'roofing', judul: 'B.A. Penyerahan Terpal',
        sub: noTerpalKosong ? 'Nomor surat belum diisi'
           : (tglTerpalKosong ? 'Tanggal surat belum diisi' : data.noBATerpal),
        subKelas: (noTerpalKosong || tglTerpalKosong) ? 'perlu' : 'nomor',
        aksi: 'tingkat:terpal:' + idx
      });
    }

    /* Kelompok ketiga: pemantauan sesudah bantuan diserahkan. Berlaku
       kalau laporannya menerima material selain terpal - yang dipantau
       memang pemanfaatan bahan bangunannya. */
    html += '<div class="rkm-pisah"></div>' +
      '<div class="rkm-kep"><span class="material-symbols-outlined">fact_check</span>Pemantauan</div>';
    if (!dptLain) {
      html += baris({ judul: 'Laporan Monitoring', mati: true,
        sub: 'Laporan ini tidak menerima material selain terpal' });
    } else {
      html += baris({
        ikon: 'fact_check', judul: 'Laporan Monitoring',
        sub: ada(data.tglMonitoring) ? 'Unduh PDF atau buka dokumen Docs'
           : 'Tanggal monitoring belum diisi',
        subKelas: ada(data.tglMonitoring) ? '' : 'perlu',
        aksi: 'tingkat:monitoring:' + idx
      });
    }
    return html;
  }

  /* ── tingkat kedua: Laporan JITUPASNA ──
     PDF ditaruh di atas karena itu yang dipakai sehari-hari: dibuat di
     perangkat, tidak menunggu server, dan tata letaknya sudah mengikuti
     FORMAT JITUPASNA. Dokumen Docs tetap ada untuk yang perlu disunting
     dulu sebelum ditandatangani. */
  function susunLaporan(data) {
    const idx = data.idx;
    const adaLaporan = ada(data.linkLaporan);
    const nFoto = (window.rkDokJitupasna && typeof rkDokJitupasna.jumlahFoto === 'function')
      ? rkDokJitupasna.jumlahFoto(data) : 0;
    let html = '<div class="rkm-balik" role="menuitem" tabindex="0"' +
      ' onclick="rkMenuCetak.jalan(this,&quot;tingkat:akar&quot;)"' +
      ' onkeydown="rkMenuCetak.tik(event,this,&quot;tingkat:akar&quot;)">' +
      '<span class="material-symbols-outlined">arrow_back</span>Laporan JITUPASNA</div>' +
      '<div class="rkm-pisah"></div>';

    html += '<div class="rkm-kep"><span class="material-symbols-outlined">picture_as_pdf</span>Siap cetak</div>';
    html += baris({
      ikon: 'download', judul: 'Unduh PDF',
      sub: 'Disusun di perangkat · ' + (nFoto ? nFoto + ' foto' : 'tanpa foto'),
      aksi: 'pdf:' + idx, ujung: 'chevron_right'
    });

    /* Laporan kejadian masif hanya ditawarkan kalau laporan ini memang
       bagian dari kejadian yang merusak banyak rumah - kalau cuma satu
       dua rumah, dokumen per rumah yang benar. */
    const nMasif = (window.rkDokMasif && typeof rkDokMasif.jumlah === 'function')
      ? rkDokMasif.jumlah(data) : 0;
    if (nMasif >= 5) {
      html += baris({
        ikon: 'home_work', judul: 'Laporan kejadian masif',
        sub: nMasif + ' rumah sekejadian · lengkap dengan daftar BNBA',
        aksi: 'masif:' + idx, ujung: 'chevron_right'
      });
    }

    html += '<div class="rkm-pisah"></div>' +
      '<div class="rkm-kep"><span class="material-symbols-outlined">edit_document</span>Bisa disunting</div>';
    html += baris({
      ikon: 'description', judul: 'Dokumen Google Docs',
      sub: adaLaporan ? 'Sudah pernah dibuat - buka' : 'Belum pernah dibuat',
      aksi: adaLaporan ? 'buka:' + data.linkLaporan : 'cetak:laporan:' + idx,
      aksiUlang: adaLaporan ? 'ulang:laporan:' + idx : ''
    });
    return html;
  }

  /* Satu baris lampiran, dipakai ketiga dokumen yang punya lampiran.
     Diredupkan kalau fotonya memang belum ada - lebih jelas daripada
     baris yang bisa ditekan lalu memunculkan peringatan. */
  function barisLampiran(idx, jenis, data) {
    const nama = jenis === 'monitoring' ? 'Lampiran Monitoring' : 'Lampiran Serah Terima';
    let n = 0;
    try { n = rkDokLampiran.jumlahFoto(data, jenis); } catch (e) {}
    let html = '<div class="rkm-pisah"></div>' +
      '<div class="rkm-kep"><span class="material-symbols-outlined">photo_library</span>Lampiran</div>';
    if (!n) {
      html += baris({ judul: nama, mati: true, sub: 'Belum ada foto' });
    } else {
      html += baris({
        ikon: 'download', judul: nama,
        sub: 'Disusun di perangkat \u00b7 ' + n + ' foto',
        aksi: 'lampiran:' + jenis + ':' + idx
      });
    }
    return html;
  }

  /* ── tingkat kedua: B.A. Penyerahan Terpal ──
     Tadinya langsung mengunduh karena hanya punya satu bentuk; sejak
     ada lampirannya, ia ikut bertingkat seperti yang lain. */
  function susunTerpal(data) {
    const idx = data.idx;
    let html = '<div class="rkm-balik" role="menuitem" tabindex="0"' +
      ' onclick="rkMenuCetak.jalan(this,&quot;tingkat:akar&quot;)"' +
      ' onkeydown="rkMenuCetak.tik(event,this,&quot;tingkat:akar&quot;)">' +
      '<span class="material-symbols-outlined">arrow_back</span>B.A. Penyerahan Terpal</div>' +
      '<div class="rkm-pisah"></div>';
    html += '<div class="rkm-kep"><span class="material-symbols-outlined">picture_as_pdf</span>Siap cetak</div>';
    html += baris({
      ikon: 'download', judul: 'Unduh PDF',
      sub: 'Disusun di perangkat \u00b7 1 lembar',
      aksi: 'terpal:' + idx
    });
    html += barisLampiran(idx, 'serahTerima', data);
    return html;
  }

  /* ── tingkat kedua: Laporan Monitoring ──
     Dua bentuk seperti dokumen lain: PDF yang disusun di perangkat,
     dan dokumen Docs lama yang bisa disunting. */
  function susunMonitoring(data) {
    const idx = data.idx;
    let html = '<div class="rkm-balik" role="menuitem" tabindex="0"' +
      ' onclick="rkMenuCetak.jalan(this,&quot;tingkat:akar&quot;)"' +
      ' onkeydown="rkMenuCetak.tik(event,this,&quot;tingkat:akar&quot;)">' +
      '<span class="material-symbols-outlined">arrow_back</span>Laporan Monitoring</div>' +
      '<div class="rkm-pisah"></div>';
    html += '<div class="rkm-kep"><span class="material-symbols-outlined">picture_as_pdf</span>Siap cetak</div>';
    html += baris({
      ikon: 'download', judul: 'Unduh PDF',
      sub: 'Disusun di perangkat \u00b7 2 halaman',
      aksi: 'monitoring:' + idx
    });
    html += barisLampiran(idx, 'monitoring', data);
    return html;
  }

  /* ── tingkat kedua: B.A. Penyerahan Barang ──
     Pola yang sama dengan Laporan JITUPASNA. Jalur Docs lama tetap ada:
     ia masih dipakai kalau dokumennya perlu disunting dulu sebelum
     ditandatangani. */
  function susunSerah(data) {
    const idx = data.idx;
    let html = '<div class="rkm-balik" role="menuitem" tabindex="0"' +
      ' onclick="rkMenuCetak.jalan(this,&quot;tingkat:akar&quot;)"' +
      ' onkeydown="rkMenuCetak.tik(event,this,&quot;tingkat:akar&quot;)">' +
      '<span class="material-symbols-outlined">arrow_back</span>B.A. Penyerahan Barang</div>' +
      '<div class="rkm-pisah"></div>';
    html += '<div class="rkm-kep"><span class="material-symbols-outlined">picture_as_pdf</span>Siap cetak</div>';
    html += baris({
      ikon: 'download', judul: 'Unduh PDF',
      sub: 'Disusun di perangkat \u00b7 2 lembar',
      aksi: 'serah:' + idx
    });
    html += barisLampiran(idx, 'serahTerima', data);
    return html;
  }

  /* Pindah tingkat: isinya diganti di tempat, menunya tidak ditutup -
     kalau ditutup lalu dibuka lagi, tirainya berkedip dan letaknya
     berpindah. */
  function tingkat(nama) {
    if (!pop || !dataAktif) return;
    pop.innerHTML = nama === 'laporan' ? susunLaporan(dataAktif)
      : nama === 'serah' ? susunSerah(dataAktif)
      : nama === 'monitoring' ? susunMonitoring(dataAktif)
      : nama === 'terpal' ? susunTerpal(dataAktif) : susun(dataAktif);
    const pertama = pop.querySelector('.rkm-opsi:not(.mati), .rkm-balik');
    if (pertama) { try { pertama.focus({ preventScroll: true }); } catch (e) {} }
  }

  function buka(tombol, idx) {
    if (pop) { tutup(); return; }
    const semua = (typeof allData !== 'undefined' && Array.isArray(allData)) ? allData : [];
    const data = semua.find(function (d) { return d.idx == idx; });
    if (!data) return;
    pemicu = tombol;
    dataAktif = data;

    tirai = document.createElement('div');
    tirai.className = 'rkx-tirai';
    tirai.addEventListener('click', tutup);
    document.body.appendChild(tirai);

    pop = document.createElement('div');
    pop.className = 'rkx-pop rkm';
    pop.setAttribute('role', 'menu');
    pop.innerHTML = susun(data);
    document.body.appendChild(pop);

    /* Layar sempit: memakai bentuk lembar-bawah yang sudah ada, jadi tidak
       perlu menu kedua yang dirawat sendiri. */
    const sempit = document.documentElement.hasAttribute('data-saku') || window.innerWidth < 560;
    if (sempit) {
      pop.classList.add('lembar-bawah');
    } else {
      const grup = tombol.closest('.rkd-cetak-grup') || tombol;
      const r = grup.getBoundingClientRect();
      const lebar = Math.min(Math.max(r.width, 330), window.innerWidth - 24);
      pop.style.width = lebar + 'px';
      pop.style.left = Math.max(12, Math.min(r.left, window.innerWidth - lebar - 12)) + 'px';
      pop.style.bottom = (window.innerHeight - r.top + 8) + 'px';
      pop.setAttribute('data-arah', 'atas');
    }
    document.addEventListener('keydown', saatTombol, true);
    window.addEventListener('resize', tutup);
  }

  /* Satu pintu untuk semua aksi baris, supaya menunya selalu tertutup
     lebih dulu - kalau tidak, tirainya menutupi berkas yang baru dibuka. */
  function jalan(el, perintah) {
    const bagi = String(perintah || '').split(':');
    const jenis = bagi[0];
    /* Pindah tingkat justru TIDAK boleh menutup menunya. */
    if (jenis === 'tingkat') { tingkat(bagi[1]); return; }
    tutup();
    if (jenis === 'buka') {
      const tautan = String(perintah).slice(5);
      if (tautan) window.open(tautan, '_blank');
      return;
    }
    if (jenis === 'lampiran') {
      const macam = bagi[1], idx = bagi[2];
      setTimeout(function () {
        try { rkDokLampiran.cetak(idx, macam); }
        catch (e) { console.error('[menu cetak] lampiran', e); }
      }, 60);
      return;
    }
    if (jenis === 'monitoring') {
      const idx = bagi[1];
      setTimeout(function () {
        try { rkDokMonitoring.cetak(idx); }
        catch (e) { console.error('[menu cetak] monitoring', e); }
      }, 60);
      return;
    }
    if (jenis === 'terpal') {
      const idx = bagi[1];
      setTimeout(function () {
        try { rkDokTerpal.cetak(idx); }
        catch (e) { console.error('[menu cetak] terpal', e); }
      }, 60);
      return;
    }
    if (jenis === 'serah') {
      const idx = bagi[1];
      setTimeout(function () {
        try { rkDokSerah.cetak(idx); }
        catch (e) { console.error('[menu cetak] serah', e); }
      }, 60);
      return;
    }
    if (jenis === 'kirim') {
      const idx = bagi[1];
      setTimeout(function () {
        try { rkDokKirim.cetak(idx); }
        catch (e) { console.error('[menu cetak] kirim', e); }
      }, 60);
      return;
    }
    if (jenis === 'masif') {
      const idx = bagi[1];
      setTimeout(function () {
        try { rkDokMasif.cetak(idx); }
        catch (e) { console.error('[menu cetak] masif', e); }
      }, 60);
      return;
    }
    if (jenis === 'pdf') {
      const idx = bagi[1];
      setTimeout(function () {
        try { rkDokJitupasna.cetak(idx); }
        catch (e) { console.error('[menu cetak] pdf', e); }
      }, 60);
      return;
    }
    if (jenis === 'cetak' || jenis === 'ulang') {
      const docType = bagi[1], idx = bagi[2];
      setTimeout(function () {
        try { cetakLaporanPDF(idx, docType, jenis === 'ulang'); }
        catch (e) { console.error('[menu cetak]', e); }
      }, 60);
    }
  }

  /* Baris bukan <button> lagi, jadi Enter dan Spasi harus ditangani
     sendiri supaya menunya tetap bisa dipakai tanpa tetikus. */
  function tik(e, el, perintah) {
    if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Spacebar') return;
    e.preventDefault();
    jalan(el, perintah);
  }

  return { buka: buka, tutup: tutup, jalan: jalan, tik: tik };
})();

        async function cetakLaporanPDF(idx, docType = 'laporan', isReload = false) {
            const item = allData.find(d => d.idx == idx);
            if(!item) return;

            // Validasi Tanggal Wajib Isi
            if (docType === 'serahTerima') {
                const tglInput = document.getElementById('input-tgl-serahTerima');
                if (tglInput && !tglInput.value) return customAlert('Mohon isi Tanggal B.A Serah Terima terlebih dahulu!', 'warning');
            } else if (docType === 'monitoring') {
                const tglInput = document.getElementById('input-tgl-monitoring');
                if (tglInput && !tglInput.value) return customAlert('Mohon isi Tanggal Monitoring terlebih dahulu!', 'warning');
            }

            // Loading diarahkan ke tombol yang di-klik
            let btnCetak;
            let originalText = "";
            
            if (docType === 'laporan') {
                btnCetak = isReload ? document.getElementById('btn-reload-pdf') : document.getElementById('btn-cetak-pdf');
            } else {
                btnCetak = document.getElementById(`cetak-${docType}-btn`);
            }
            
            if (btnCetak) {
                originalText = btnCetak.innerHTML;
                btnCetak.disabled = true;
                btnCetak.innerHTML = '<span class="material-symbols-outlined text-sm animate-spin">progress_activity</span>';
                if (!isReload && docType === 'laporan') btnCetak.innerHTML += ' Proses...';
                if (docType !== 'laporan') btnCetak.innerHTML += ' Proses...';
            }

            // Logika Pemilihan Foto Berdasarkan Jenis Dokumen
            let targetPhotos = [];
            if (docType === 'laporan') {
                targetPhotos = item.photos || [];
            } else if (docType === 'serahTerima') {
                const fotoST = item.fotoSerahTerima !== undefined ? item.fotoSerahTerima : item.linkSerahTerima;
                targetPhotos = fotoST ? String(fotoST).split(',').map(s => s.trim()).filter(Boolean) : [];
            } else if (docType === 'monitoring') {
                const fotoMon = item.fotoMonitoring !== undefined ? item.fotoMonitoring : item.linkMonitoring;
                targetPhotos = fotoMon ? String(fotoMon).split(',').map(s => s.trim()).filter(Boolean) : [];
            }

            // 1. Format Tanggal
            const tglAsesmen = item.tanggalWaktu || 'Belum ada tanggal';
	    // --- Logika Penentuan Desa / Kelurahan ---
            const kecamatanKota = ['kaliwates', 'patrang', 'sumbersari'];
            const kecRaw = (item.kec || '').toLowerCase().trim();
            const jenisWilayah = kecamatanKota.includes(kecRaw) ? 'Kelurahan' : 'Desa';
            const namaDesaKelurahan = item.desakelurahan ? `${jenisWilayah} ${item.desakelurahan}` : '-';
            
            // 2. Merakit Daftar menjadi berurut ke bawah
            let bantuanText = "- Belum ada bantuan";
            if (item.bantuan && typeof item.bantuan === 'object') {
                let listBantuan = [];
                let counter = 1;
                // Ekstrak objek bantuan menjadi teks list berurut
                for (const [material, jumlah] of Object.entries(item.bantuan)) {
                    if (parseFloat(jumlah) > 0) {
                        listBantuan.push(`${counter}. ${material}: ${jumlah}`);
                        counter++;
                    }
                }
                if (listBantuan.length > 0) {
                let combined = [];
                const batasKiri = 5; // Batas maksimal item yang memanjang ke bawah
                const maxRows = Math.max(batasKiri, listBantuan.length - batasKiri);

                for (let i = 0; i < maxRows; i++) {
                    let left = listBantuan[i] || "";
                    let right = listBantuan[i + batasKiri] || "";

                    // Menggabungkan kiri dan kanan menggunakan karakter Tab (\t)
                    if (left && right) {
                        // Gunakan 2 atau 3 \t agar jaraknya cukup di Google Docs
                        combined.push(`${left}\t\t${right}`);
                    } else if (left) {
                        combined.push(left);
                    } else if (right) {
                        combined.push(`\t\t\t${right}`);
                    }
                }
                bantuanText = combined.join('\n');
            }
            }

            /* Pemecahan daftarnya dipakai bersama dengan dokumen JITUPASNA
               yang disusun di peramban - satu sumber, supaya kedua jalur
               tidak pernah memecah daftar dengan cara yang berbeda.
               Daftar gelar akademiknya tinggal di modul itu. */
            const personilText = rkDokJitupasna.nomori(
                rkDokJitupasna.personil(item.personil), "- Belum ada data personil");

            // --- FUNGSI PEMBANTU ---
            const formatRp = (angka) => {
                if (!angka || isNaN(parseFloat(angka)) || parseFloat(angka) === 0) return "-";
                return "Rp " + new Intl.NumberFormat('id-ID').format(parseFloat(angka));
            };

            const toDms = (deg, isLat) => {
                if (!deg) return "";
                const absolute = Math.abs(deg);
                const degrees = Math.floor(absolute);
                const minutesNotTruncated = (absolute - degrees) * 60;
                const minutes = Math.floor(minutesNotTruncated);
                const seconds = ((minutesNotTruncated - minutes) * 60).toFixed(1);
                const direction = isLat ? (deg >= 0 ? "N" : "S") : (deg >= 0 ? "E" : "W");
                return `${degrees}° ${minutes}' ${seconds}" ${direction}`;
            };
            
            const koordinatString = (item.lat && item.lng) ? `${toDms(item.lat, true)} • ${toDms(item.lng, false)}` : '-';
            const ukuranStr = (item.panjang && item.lebar) ? `${item.panjang} x ${item.lebar} Meter` : '-';

            // Unsur yang terlibat & rekomendasi - pemecahnya sama dengan
            // yang dipakai dokumen JITUPASNA di peramban.
            const unsurText = rkDokJitupasna.nomori(
                rkDokJitupasna.unsur(item.unsur), "- Belum ada data unsur");
            const rekomendasiText = rkDokJitupasna.nomori(
                rkDokJitupasna.rekomendasi(item.rekomendasi), "NIHIL");

            // 3. Mapping Presisi ke Placeholder Google Docs
            const payload = {
                mode: 'generatePDF',
		docType: docType,
                nama: item.nama || 'Tanpa Nama',
		photos: targetPhotos,
                laporanId: item.timestamp,
                columnName: docType === 'laporan' ? 'Link Laporan' : null,
		oldLinkUrl: docType === 'laporan' ? item.linkLaporan : (docType === 'serahTerima' ? (item.fotoSerahTerima !== undefined ? item.fotoSerahTerima : item.linkSerahTerima) : (item.fotoMonitoring !== undefined ? item.fotoMonitoring : item.linkMonitoring)),
                replacements: {
                    '<<BENCANA>>': item.bencana || '-',
                    '<<SEKTOR>>': item.sektor || '-',
                    '<<SUB SEKTOR>>': item.subsektor || '-', // Di Docs pakai SPASI
                    '<<JALAN_DUSUN>>': item.jalandusun || '-',
                    '<<RT>>': item.rt || '-',
                    '<<RW>>': item.rw || '-',
                    '<<KELURAHAN_DESA>>': namaDesaKelurahan,
                    '<<KECAMATAN>>': item.kec || '-',
                    '<<KOORDINAT>>': koordinatString,
                    
                    '<<NAMA_KORBAN>>': item.nama || '-',
                    '<<ANGGOTA_KELUARGA>>': item.jumlahKeluarga || '-', // Di Docs tulisannya ini
                    '<<STATUS_RUMAH>>': item.statusRumah || '-',
                    '<<TEMPAT_SEMENTARA>>': item.tempatTinggal || '-', // Di Docs tulisannya ini
                    
                    '<<HARI>>': item.dateObj ? item.dateObj.toLocaleDateString('id-ID', { weekday: 'long' }) : '-',
                    '<<TANGGAL>>': item.dateObj ? item.dateObj.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }) : '-',
                    '<<WAKTU>>': item.dateObj ? item.dateObj.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' WIB' : '-',
                    
                    '<<BAGIAN_KERUSAKAN>>': item.bagianRusak || '-',
                    '<<JENIS_KONSTRUKSI>>': item.konstruksi || '-',
                    '<<UKURAN_KERUSAKAN>>': ukuranStr,
                    '<<KATEGORI_KERUSAKAN>>': item.kerusakan || '-',
                    '<<NILAI_KERUSAKAN>>': formatRp(item.nilaiKerusakan),
                    '<<NILAI_KERUGIAN>>': formatRp(item.nilaiKerugian),
                    
                    '<<DAFTAR_BANTUAN>>': bantuanText,
                    '<<DAFTAR_PERSONIL>>': personilText,
                    '<<DAFTAR_UNSUR>>': unsurText,
                    
                    '<<PENGKAJIAN_DAMPAK>>': item.pengkajian || '-',
                    '<<REKOMENDASI>>': rekomendasiText,

		    // --- TAMBAHKAN 3 BARIS INI ---
                    '<<NO_SURAT_1>>': item.noSuratPengiriman || '-',
                    '<<NO_SURAT_2>>': item.noBAPenyerahan || '-',
                    '<<NO_SURAT_3>>': item.noBATerpal || '-',
                    // -----------------------------

                    // Untuk Berita Acara Terpal
                    '<<terpal3x4>>': (item.bantuan && item.bantuan['Terpal 3x4m'] && parseFloat(item.bantuan['Terpal 3x4m']) > 0) ? item.bantuan['Terpal 3x4m'] : '-',
                    '<<terpal5x6>>': (item.bantuan && item.bantuan['Terpal 5x6m'] && parseFloat(item.bantuan['Terpal 5x6m']) > 0) ? item.bantuan['Terpal 5x6m'] : '-',
                    
                    // Untuk Tanggal Input Manual
                    '<<TANGGAL_ST>>': document.getElementById('input-tgl-serahTerima') && document.getElementById('input-tgl-serahTerima').value ? formatTanggalLaporan(document.getElementById('input-tgl-serahTerima').value) : '-',
                    '<<TANGGAL_MT>>': document.getElementById('input-tgl-monitoring') && document.getElementById('input-tgl-monitoring').value ? formatTanggalLaporan(document.getElementById('input-tgl-monitoring').value) : '-',
                }
            };

            // --- PROSES KIRIM KE SERVER ---
            try {
                const response = await fetch(DATA_URL, {
                    method: 'POST',
                    redirect: 'follow', // Wajib ditambah agar GAS tidak error CORS
                    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                    body: JSON.stringify(payload)
                });
                
                // Ambil respons sebagai teks dulu untuk mencegah error parse JSON
                const textResponse = await response.text(); 
                
                try {
                    const result = JSON.parse(textResponse);
                    if (result.status === 'sukses') {
                        showNotification(isReload ? 'Laporan Diperbarui & Ditimpa!'
                            : (docType === 'laporan' ? 'Dokumen laporan berhasil dibuat - bisa langsung disunting.' : 'Berkas berhasil dibuat!'));
                        window.open(result.pdfUrl, '_blank'); 
                        
                        // Kembalikan struktur HTML tombol sebelum merender ulang sidebar
                        if (btnCetak) {
                            btnCetak.innerHTML = originalText;
                        }

                        // Update Instan tanpa refresh web
                        if (docType === 'laporan') {
                            item.linkLaporan = result.pdfUrl;
                            openSidebarWithData(item);
                        }
                    } else {
                        showNotification('Gagal membuat berkas: ' + result.message);
                        console.error('Error GAS:', result.message);
                        // KEMBALIKAN TEKS JIKA GAGAL DARI SERVER
                        if (btnCetak) btnCetak.innerHTML = originalText; 
                    }
                } catch(e) {
                    console.error("Crash di Dashboard:", e.message, "\nRespons Server:", textResponse);
                    showNotification('Terjadi error di tampilan. Cek F12.');
                    // KEMBALIKAN TEKS JIKA CRASH
                    if (btnCetak) btnCetak.innerHTML = originalText; 
                }
                
            } catch (error) {
                console.error('Error Jaringan:', error);
                showNotification('Terjadi kesalahan koneksi saat membuat berkas.');
                // KEMBALIKAN TEKS JIKA ERROR JARINGAN
                if (btnCetak) btnCetak.innerHTML = originalText; 
            } finally {
                // PERBAIKAN UTAMA:
                // HANYA aktifkan kembali tombolnya (hilangkan loading).
                // JANGAN timpa innerHTML di sini, karena akan merusak teks "Buka Laporan" yang baru saja diatur oleh fungsi sukses di atas.
                if (btnCetak) {
                    btnCetak.disabled = false;
                }
            }
        }

/* Nama yang dikenali petugas untuk kolom tujuan unggahan. */
function rkLabelKolom(kolom) {
    return ({
        'Link Disposisi': 'Dokumen laporan kejadian',
        'Link Dokumen Serah Terima': 'Dokumen serah terima',
        'Link Dokumen Monitoring': 'Dokumen monitoring',
        'Link Serah Terima': 'Foto serah terima',
        'Link Monitoring': 'Foto monitoring',
        'Link Dokumentasi': 'Foto kejadian',
        'Link Foto Identitas': 'Foto KTP/KK',
        'Link Foto Kegiatan': 'Foto kegiatan'
    })[kolom] || kolom;
}

/* Foto dikecilkan sebelum diunggah dari panel detail: sisi terpanjang maks.
   `sisi` px, JPEG mutu `mutu`. Bentuk hasilnya sama dengan readFileAsBase64. */
function rkKecilkanFoto(file, sisi, mutu) {
    return new Promise(function (ok, gagal) {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = function () {
            let w = img.naturalWidth, h = img.naturalHeight;
            const skala = Math.min(1, sisi / Math.max(w, h));
            w = Math.round(w * skala); h = Math.round(h * skala);
            const c = document.createElement('canvas');
            c.width = w; c.height = h;
            const x = c.getContext('2d');
            x.fillStyle = '#fff'; x.fillRect(0, 0, w, h);   // PNG transparan tidak jadi hitam
            x.drawImage(img, 0, 0, w, h);
            URL.revokeObjectURL(url);
            const nama = String(file.name || 'foto').replace(/\.[^.]+$/, '') + '.jpg';
            ok({ fileName: nama, fileType: 'image/jpeg', fileData: c.toDataURL('image/jpeg', mutu).split(',')[1] });
        };
        img.onerror = function () { URL.revokeObjectURL(url); gagal(new Error('Foto tidak bisa dibaca')); };
        img.src = url;
    });
}

async function handleSidebarUpload(fileType, reportIndex) {
            
            const UPLOAD_URL = DATA_URL;
            let fileInput;
            let uploadButton;
            let columnName;
            
            if (fileType === 'disposisi') {
                fileInput = document.getElementById('file-disposisi-input');
                uploadButton = document.getElementById('upload-disposisi-btn');
                columnName = 'Link Disposisi'; 
            } else if (fileType === 'serahTerima') {
                fileInput = document.getElementById('file-serahTerima-input'); 
                uploadButton = document.getElementById('upload-serahTerima-btn');
                columnName = 'Link Serah Terima'; 
            } else if (fileType === 'monitoring') {
                fileInput = document.getElementById('file-monitoring-input');
                uploadButton = document.getElementById('upload-monitoring-btn');
                columnName = 'Link Monitoring'; 
            } else if (fileType === 'dokumentasi') {
                fileInput = document.getElementById('file-dokumentasi-input');
                uploadButton = null; 
                columnName = 'Link Dokumentasi'; 
            } else if (fileType === 'dokumen') {
                // tile Dokumen: kolom tujuan mengikuti jenis yang dipilih
                fileInput = document.getElementById('file-dokumen-input');
                uploadButton = document.getElementById('upload-dokumen-btn');
                const pilihanJenis = document.querySelector('#sidebar input[name="jenis-dokumen"]:checked');
                var jenisDokumen = pilihanJenis ? pilihanJenis.value : 'disposisi';
                columnName = { disposisi: 'Link Disposisi', serahTerima: 'Link Dokumen Serah Terima', monitoring: 'Link Dokumen Monitoring' }[jenisDokumen] || 'Link Disposisi';
            } else if (fileType === 'identitas' || fileType === 'kegiatan') {
                fileInput = document.getElementById('file-' + fileType + '-input');
                uploadButton = null;
                columnName = fileType === 'identitas' ? 'Link Foto Identitas' : 'Link Foto Kegiatan';
            } else {
                showNotification('Tipe file upload tidak dikenal.');
                return;
            }

            if (!fileInput || fileInput.files.length === 0) {
                showNotification('Gagal: Silakan pilih setidaknya satu file terlebih dahulu.');
                return;
            }

            const filesToUpload = fileInput.files;
            const reportData = allData.find(item => item.idx == reportIndex);

            if (!reportData) {
                showNotification('Gagal: Data laporan tidak ditemukan.');
                return;
            }

            let originalContent = '';
            let addPhotoBox = null;

            const jenisGaleri = ['dokumentasi', 'identitas', 'kegiatan'].includes(fileType);
            if (jenisGaleri) {
                addPhotoBox = document.getElementById(fileType === 'dokumentasi' ? 'add-photo-btn' : 'add-photo-btn-' + fileType);
                
                if(addPhotoBox) {
                    originalContent = addPhotoBox.innerHTML;
                    // Kartu unggah: pratinjau foto yang sedang dikirim + cincin progres (lihat gaya rk-unggah-foto)
                    addPhotoBox.innerHTML =
                        '<img class="rkd-unggah-pratinjau" alt="">' +
                        '<span class="rkd-unggah-cincin"><svg viewBox="0 0 44 44" aria-hidden="true"><circle class="jalur" cx="22" cy="22" r="18"/><circle class="isi" cx="22" cy="22" r="18" pathLength="100"/></svg>' +
                        '<b id="upload-progress-text">0/' + filesToUpload.length + '</b></span>' +
                        '<span class="rkd-unggah-label">Mengunggah</span>';
                    addPhotoBox.onclick = null;
                    addPhotoBox.classList.add('rkd-foto-unggah');
                    addPhotoBox.setAttribute('role', 'status');
                    addPhotoBox.setAttribute('aria-live', 'polite');
                }
            } else if (uploadButton) {
                // Tombol progres: latar terisi dari kiri + cincin mini (lihat gaya rk-unggah-foto)
                originalContent = uploadButton.innerHTML;
                uploadButton.disabled = true;
                uploadButton.classList.add('rkd-tombol-unggah');
                uploadButton.setAttribute('aria-live', 'polite');
                uploadButton.innerHTML =
                    '<span class="rkd-tu-isi" aria-hidden="true"></span>' +
                    '<svg class="rkd-tu-cincin" viewBox="0 0 20 20" aria-hidden="true"><circle class="jalur" cx="10" cy="10" r="7.5"/><circle class="isi" cx="10" cy="10" r="7.5" pathLength="100"/></svg>' +
                    '<span class="rkd-tu-teks">Mengunggah</span><b class="rkd-tu-angka">0/' + filesToUpload.length + '</b>';
            }
            
            let filesUploaded = 0;
            let berkasAntre = 0;         // berkas yang disimpan di antrean karena tanpa sinyal
            let nilaiKolomBaru = null;   // isi kolom terbaru dari balasan server
            const jumlahBerkas = filesToUpload.length;
            let urlPratinjau = null;
            // selesai = berkas yang sudah terkirim; sedang = nomor berkas yang sedang dikirim (0 = tidak ada)
            const wadahProgres = jenisGaleri ? addPhotoBox : uploadButton;
            const aturUnggah = function (selesai, sedang) {
                if (!wadahProgres) return;
                const isi = wadahProgres.querySelector('.isi');
                const pita = wadahProgres.querySelector('.rkd-tu-isi');
                const angka = jenisGaleri ? document.getElementById('upload-progress-text') : wadahProgres.querySelector('.rkd-tu-angka');
                if (angka) angka.textContent = (sedang || selesai) + '/' + jumlahBerkas;
                // selagi satu berkas dikirim, progres merayap pelan ke ~85% bagiannya; begitu selesai, melompat penuh
                const tuju = sedang ? (selesai + 0.85) / jumlahBerkas : selesai / jumlahBerkas;
                const lambat = sedang ? '9s cubic-bezier(.1,.6,.3,1)' : '.35s ease';
                if (isi) {
                    isi.style.transition = 'stroke-dashoffset ' + lambat;
                    void isi.getBoundingClientRect();
                    isi.style.strokeDashoffset = String(100 - tuju * 100);
                }
                if (pita) {
                    pita.style.transition = 'transform ' + lambat;
                    void pita.getBoundingClientRect();
                    pita.style.transform = 'scaleX(' + tuju + ')';
                }
            };
            const tampilkanPratinjau = function (file) {
                if (!addPhotoBox || !file || !/^image\//.test(file.type)) return;
                const img = addPhotoBox.querySelector('.rkd-unggah-pratinjau');
                if (!img) return;
                if (urlPratinjau) URL.revokeObjectURL(urlPratinjau);
                urlPratinjau = URL.createObjectURL(file);
                img.onload = function () { img.classList.add('ada'); addPhotoBox.classList.add('ada-pratinjau'); };
                img.src = urlPratinjau;
            };

            try {
                for (const file of filesToUpload) {
                    const nomor = filesUploaded + 1;
                    if (jenisGaleri) {
                        tampilkanPratinjau(file);
                        aturUnggah(filesUploaded, nomor);
                    } else if (uploadButton) {
                        aturUnggah(filesUploaded, nomor);
                    }
                    // Foto kamera HP bisa 4-8 MB; dikecilkan dulu (sisi terpanjang 1600 px)
                    // supaya cepat terkirim di sinyal lemah dan hemat ruang antrean.
                    // Dokumen (PDF dll.) dan gambar yang gagal dibaca dikirim apa adanya.
                    const fileBase64 = (/^image\/(jpe?g|png|webp)$/i.test(file.type) && file.size > 400 * 1024)
                        ? await rkKecilkanFoto(file, 1600, 0.8).catch(function () { return readFileAsBase64(file); })
                        : await readFileAsBase64(file);
                    
                    const payload = {
                        mode: 'update', 
                        file: fileBase64,
                        laporanId: reportData.timestamp,
                        columnName: columnName,
                        folderData: {
                            jenisBencana: reportData.bencana,
                            alamatDesa: reportData.desakelurahan,
                            alamatKecamatan: reportData.kec,
                            namaKK: reportData.nama
                        },
                        fileIndex: nomor, 
                        tanggalLaporan: reportData.tanggalWaktu ? reportData.tanggalWaktu.split(' ').slice(0, 3).join(' ') : ""
                    };

                    // Balasan server DIBACA (dulu no-cors): kalau server menolak - mis. kolomnya
                    // belum ada karena GAS belum di-deploy - petugas melihat galatnya, bukan
                    // mengira berkasnya tersimpan.
                    // Tanpa sinyal: disimpan di antrean perangkat dan terkirim otomatis.
                    // Ditolak server: galatnya ditampilkan - mis. kolom belum ada karena
                    // GAS belum di-deploy - supaya petugas tidak mengira berkasnya tersimpan.
                    let kirimanUnggah;
                    try {
                        kirimanUnggah = await window.OFFLINE.kirimPenting(payload, rkLabelKolom(columnName) + ' · ' + (reportData.nama || 'laporan'));
                    } catch (e) {
                        const pesanServer = String(e.message || 'server tidak memberi jawaban yang bisa dibaca.').replace(/^Terjadi Kesalahan Server:\s*/, '');
                        throw new Error(/tidak ditemukan/i.test(pesanServer)
                            ? pesanServer + ' Deploy ulang GAS GABUNGAN versi terbaru (kolomnya dibuat otomatis), lalu unggah lagi.'
                            : pesanServer);
                    }
                    if (!kirimanUnggah.terkirim) {
                        berkasAntre++;
                        filesUploaded++;
                        aturUnggah(filesUploaded, 0);
                        continue;
                    }
                    const hasilUnggah = kirimanUnggah.hasil || {};
                    if (hasilUnggah.nilai !== undefined) nilaiKolomBaru = hasilUnggah.nilai;
                    filesUploaded++;
                    aturUnggah(filesUploaded, 0);
                }

                // cincin penuh + centang sebentar sebelum panel ditutup
                if (jenisGaleri && addPhotoBox) {
                    addPhotoBox.classList.add('selesai');
                    const angka = document.getElementById('upload-progress-text');
                    if (angka) angka.innerHTML = '<span class="material-symbols-outlined">check</span>';
                    const label = addPhotoBox.querySelector('.rkd-unggah-label');
                    if (label) label.textContent = berkasAntre ? 'Tersimpan' : 'Terunggah';
                    await new Promise(function (ok) { setTimeout(ok, 700); });
                } else if (uploadButton) {
                    uploadButton.classList.add('selesai');
                    const teks = uploadButton.querySelector('.rkd-tu-teks');
                    if (teks) teks.textContent = berkasAntre ? 'Tersimpan' : 'Terunggah';
                    const angka = uploadButton.querySelector('.rkd-tu-angka');
                    if (angka) angka.innerHTML = '<span class="material-symbols-outlined">check</span>';
                    await new Promise(function (ok) { setTimeout(ok, 700); });
                }
                if (urlPratinjau) URL.revokeObjectURL(urlPratinjau);

                const namaJenis = jenisGaleri ? ' foto' : ' berkas';
                if (berkasAntre === jumlahBerkas) {
                    showNotification('Tanpa sinyal: ' + jumlahBerkas + namaJenis + ' disimpan di perangkat ini dan terkirim otomatis saat sinyal kembali.');
                } else if (berkasAntre) {
                    showNotification((jumlahBerkas - berkasAntre) + namaJenis + ' terunggah, ' + berkasAntre + ' menunggu sinyal (terkirim otomatis).');
                } else {
                    showNotification(jumlahBerkas + namaJenis + ' berhasil diunggah.');
                }
                
                // Panel detail TETAP TERBUKA supaya bisa langsung mengunggah berkas lain.
                // Tombol & pemilih berkas kembali siap; berkas baru muncul di panel
                // begitu data terbaru dari server memuatnya (rkSegarkanPanelSetelahUnggah).
                if (uploadButton) {
                    uploadButton.disabled = false;
                    uploadButton.classList.remove('rkd-tombol-unggah', 'selesai');
                    uploadButton.removeAttribute('aria-live');
                    uploadButton.innerHTML = originalContent || '<span class="material-symbols-outlined">cloud_upload</span> Unggah';
                }
                if (jenisGaleri && addPhotoBox) {
                    addPhotoBox.innerHTML = originalContent;
                    addPhotoBox.onclick = function() { document.getElementById('file-' + fileType + '-input').click(); };
                    addPhotoBox.classList.remove('rkd-foto-unggah', 'ada-pratinjau', 'selesai');
                    addPhotoBox.removeAttribute('role');
                    addPhotoBox.removeAttribute('aria-live');
                }
                fileInput.value = '';
                if (!jenisGaleri && typeof rkPilihBerkas === 'function') rkPilihBerkas(fileInput);

                // Semua berkas masih di antrean: status & data server belum berubah.
                // Catatan "menunggu sinyal" di panel sudah memberi tahu petugas.
                if (berkasAntre === jumlahBerkas) return;

                const tipeTgl = fileType === 'dokumen' ? jenisDokumen : fileType;
                // Status langsung berganti tanpa menunggu data server: serah terima →
                // menunggu monitoring, monitoring → tuntas (dokumen maupun foto).
                if (nilaiKolomBaru !== null) rkTerapkanKolomBaru(reportData, columnName, nilaiKolomBaru);
                else if (tipeTgl === 'serahTerima' || tipeTgl === 'monitoring') rkTandaiTahapTerunggah(reportData, tipeTgl);
                const kotakTgl = (tipeTgl === 'serahTerima' || tipeTgl === 'monitoring') ? document.getElementById('input-tgl-' + tipeTgl) : null;
                if (kotakTgl && !kotakTgl.value) {
                    // tanggalnya belum ada: kotak tanggal ditunjuk
                    const wadahTgl = kotakTgl.closest('.rkd-tanggal');
                    if (wadahTgl) wadahTgl.classList.add('rkd-tanggal-kosong', 'rkd-tanggal-sorot');
                    rkGulirPanelKe(kotakTgl);
                    setTimeout(function () { try { kotakTgl.focus({ preventScroll: true }); } catch (e) {} }, 400);
                    showNotification('Berkas terunggah. Sekarang isi ' + (tipeTgl === 'serahTerima' ? 'Tgl. Serah Terima' : 'Tgl. Monitoring') + ' - dipakai laporan bulanan.');
                }
                rkSegarkanPanelSetelahUnggah(reportData);
                if(fetchInterval) clearInterval(fetchInterval);
                window.__rkTarikPaksa = true;       // lewati jalan pintas "data tidak berubah"
                fetchData(); 
                fetchInterval = setInterval(function () { window.fetchData(); }, 5000);

            } catch (error) {
                console.error('Gagal upload file:', error);
                showNotification(`Gagal: ${error.message}`);
                
                if (urlPratinjau) { URL.revokeObjectURL(urlPratinjau); urlPratinjau = null; }
                if (jenisGaleri && addPhotoBox) {
                    addPhotoBox.innerHTML = originalContent;
                    addPhotoBox.onclick = function() { document.getElementById('file-' + fileType + '-input').click(); };
                    addPhotoBox.classList.remove('rkd-foto-unggah', 'ada-pratinjau', 'selesai');
                    addPhotoBox.removeAttribute('role');
                    addPhotoBox.removeAttribute('aria-live');
                } else if (uploadButton) {
                    uploadButton.disabled = false;
                    uploadButton.classList.remove('rkd-tombol-unggah', 'selesai');
                    uploadButton.removeAttribute('aria-live');
                    uploadButton.innerHTML = originalContent || '<span class="material-symbols-outlined">cloud_upload</span> Unggah';
                }
            }
        }

	/* Setelah mengunggah, panel detail tetap terbuka. Unggahan dikirim tanpa
	   balasan (no-cors), jadi tautan berkas barunya baru diketahui dari data
	   berikutnya. Fungsi ini menunggu data itu, lalu menggambar ulang panel untuk
	   laporan yang sama di posisi gulir yang sama. Tidak menggambar ulang bila:
	   panel sudah ditutup/pindah laporan, sedang mode Edit, atau petugas sedang
	   mengetik di salah satu kotak (menunggu sampai selesai). */
	/* Menggulir ISI panel detail (#sidebar-content) sampai elemen ada di tengah.
	   Jangan scrollIntoView: itu ikut menggeser bingkai #sidebar sendiri sehingga
	   kepala panel terlempar keluar layar. */
	function rkGulirPanelKe(el) {
	    const isi = document.getElementById('sidebar-content');
	    if (!isi || !el) return;
	    const beda = el.getBoundingClientRect().top - isi.getBoundingClientRect().top - (isi.clientHeight / 2) + (el.offsetHeight / 2);
	    isi.scrollTo({ top: Math.max(0, isi.scrollTop + beda), behavior: 'smooth' });
	}

	/* Balasan unggah membawa isi kolom terbaru: terapkan ke data di peramban,
	   lalu perbarui status, peta, daftar, dan panel - tanpa menunggu data server. */
	function rkTerapkanKolomBaru(laporan, kolom, nilai) {
	    const PETA = {
	        'Link Disposisi': ['linkDisposisi'], 'Link Dokumen Serah Terima': ['linkDokSerahTerima'], 'Link Dokumen Monitoring': ['linkDokMonitoring'],
	        'Link Serah Terima': ['fotoSerahTerima'], 'Link Monitoring': ['fotoMonitoring'],
	        'Link Dokumentasi': ['linkDokumentasi', 'photos'], 'Link Foto Identitas': ['linkFotoIdentitas', 'fotoIdentitas'], 'Link Foto Kegiatan': ['linkFotoKegiatan', 'fotoKegiatan']
	    };
	    const kunci = PETA[kolom];
	    if (!kunci) return;
	    const ada = function (v) { return !!v && v !== '-' && String(v).trim() !== ''; };
	    const pasang = function (x) {
	        x[kunci[0]] = nilai;
	        if (kunci[1]) x[kunci[1]] = String(nilai).split(',').map(function (u) { return u.trim(); }).filter(Boolean);
	        // penanda status: tahap berjalan bila ada foto ATAU dokumennya
	        x.linkSerahTerima = ada(x.fotoSerahTerima) ? x.fotoSerahTerima : (ada(x.linkDokSerahTerima) ? x.linkDokSerahTerima : (x.linkSerahTerima === 'baru-diunggah' ? x.linkSerahTerima : ''));
	        x.linkMonitoring = ada(x.fotoMonitoring) ? x.fotoMonitoring : (ada(x.linkDokMonitoring) ? x.linkDokMonitoring : (x.linkMonitoring === 'baru-diunggah' ? x.linkMonitoring : ''));
	    };
	    const ts = String(laporan.timestamp);
	    const sudah = [];
	    [window.rkDataAsli, typeof allData !== 'undefined' ? allData : null].forEach(function (arr) {
	        if (Array.isArray(arr)) arr.forEach(function (x) { if (String(x.timestamp) === ts && sudah.indexOf(x) === -1) { pasang(x); sudah.push(x); } });
	    });
	    if (sudah.indexOf(laporan) === -1) pasang(laporan);
	    try { applyFiltersAndProcess(false); } catch (e) {}
	    const sb = document.getElementById('sidebar');
	    if (sb && !sb.classList.contains('translate-x-full') && !sb.classList.contains('rkd-menyunting')) rkGambarUlangPanel(laporan);
	}

	/* Menggambar ulang panel detail untuk satu laporan tanpa melompat ke atas. */
	function rkGambarUlangPanel(baru) {
	    const sb = document.getElementById('sidebar');
	    if (!sb || !baru) return;
	    const cariGulir = function () {
	        const daftar = [sb].concat(Array.prototype.slice.call(sb.querySelectorAll('*')));
	        for (let i = 0; i < daftar.length; i++) {
	            const oy = getComputedStyle(daftar[i]).overflowY;
	            if ((oy === 'auto' || oy === 'scroll') && daftar[i].scrollHeight > daftar[i].clientHeight + 4) return daftar[i];
	        }
	        return null;
	    };
	    // tanggal yang baru saja diisi tapi belum sampai di data server jangan sampai hilang
	    [['serahTerima', 'tglSerahTerima'], ['monitoring', 'tglMonitoring']].forEach(function (p) {
	        const k = document.getElementById('input-tgl-' + p[0]);
	        if (k && k.value && !baru[p[1]]) baru[p[1]] = k.value;
	    });
	    const g = cariGulir(), pos = g ? g.scrollTop : 0;
	    openSidebarWithData(baru);
	    const g2 = cariGulir(); if (g2) g2.scrollTop = pos;
	    requestAnimationFrame(function () { const g3 = cariGulir(); if (g3) g3.scrollTop = pos; });
	}

	/* Unggahan serah terima / monitoring baru selesai: tahapnya ditandai sudah berjalan
	   di data peramban (penanda sementara, diganti tautan asli saat data server datang),
	   lalu peta, penghitung status, daftar tunggakan, dan panel detail diperbarui. */
	function rkTandaiTahapTerunggah(laporan, tahap) {
	    const kunci = tahap === 'serahTerima' ? 'linkSerahTerima' : 'linkMonitoring';
	    const ts = String(laporan.timestamp);
	    const ada = function (v) { return !!v && v !== '-' && String(v).trim() !== ''; };
	    [window.rkDataAsli, typeof allData !== 'undefined' ? allData : null].forEach(function (arr) {
	        if (Array.isArray(arr)) arr.forEach(function (x) { if (String(x.timestamp) === ts && !ada(x[kunci])) x[kunci] = 'baru-diunggah'; });
	    });
	    if (!ada(laporan[kunci])) laporan[kunci] = 'baru-diunggah';
	    try { applyFiltersAndProcess(false); } catch (e) {}
	    const sb = document.getElementById('sidebar');
	    if (sb && !sb.classList.contains('translate-x-full') && !sb.classList.contains('rkd-menyunting')) rkGambarUlangPanel(laporan);
	}

	function rkSegarkanPanelSetelahUnggah(laporanLama) {
	    const sb = document.getElementById('sidebar');
	    if (!sb || !laporanLama) return;
	    const tanda = function (it) {
	        return JSON.stringify(Object.keys(it || {}).filter(function (k) { return /^(link|foto)/.test(k) || k === 'photos'; }).sort().map(function (k) { return it[k]; }));
	    };
	    const sebelum = tanda(laporanLama), ts = String(laporanLama.timestamp), idxLama = String(laporanLama.idx).replace(/"/g, '');
	    const masihSama = function () { return !sb.classList.contains('translate-x-full') && !!sb.querySelector('[data-idx="' + idxLama + '"]'); };
	    const sibuk = function () {
	        const a = document.activeElement;
	        return sb.classList.contains('rkd-menyunting') || (a && sb.contains(a) && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName) && a.type !== 'file' && a.type !== 'radio');
	    };
	    const cariGulir = function () {
	        const daftar = [sb].concat(Array.prototype.slice.call(sb.querySelectorAll('*')));
	        for (let i = 0; i < daftar.length; i++) {
	            const oy = getComputedStyle(daftar[i]).overflowY;
	            if ((oy === 'auto' || oy === 'scroll') && daftar[i].scrollHeight > daftar[i].clientHeight + 4) return daftar[i];
	        }
	        return null;
	    };
	    const gambarUlang = rkGambarUlangPanel;
	    let coba = 0;
	    (function tunggu() {
	        if (!masihSama()) return;
	        const semua = Array.isArray(window.rkDataAsli) ? window.rkDataAsli : (typeof allData !== 'undefined' ? allData : []);
	        const baru = semua.find(function (x) { return String(x.timestamp) === ts; });
	        const siap = baru && tanda(baru) !== sebelum;
	        if (siap && !sibuk()) { gambarUlang(baru); return; }
	        if (++coba > 60) { if (baru && !sibuk()) gambarUlang(baru); return; }   // paling lama sekitar 1 menit
	        if (coba % 8 === 0 && !siap && typeof fetchData === 'function') { window.__rkTarikPaksa = true; fetchData(); }
	        setTimeout(tunggu, 1000);
	    })();
	}

	// Pemilih berkas di panel dokumen: nama berkas terpilih ditulis di kotaknya
	function rkPilihBerkas(inp) {
	    const kotak = inp.closest('.rkd-pilih');
	    if (!kotak) return;
	    const judul = kotak.querySelector('.rkd-pilih-teks b'), ket = kotak.querySelector('.rkd-pilih-teks s');
	    const daftar = Array.from(inp.files || []);
	    kotak.classList.toggle('terisi', daftar.length > 0);
	    if (judul) judul.textContent = daftar.length ? daftar.length + ' berkas siap diunggah' : (judul.dataset.kosong || 'Pilih berkas');
	    if (ket) ket.textContent = daftar.length ? daftar.map(function (x) { return x.name; }).join(', ') : (ket.dataset.kosong || '');
	    if (kotak.title !== undefined) kotak.title = daftar.map(function (x) { return x.name; }).join('\n');
	}

	function formatRupiah(angka) {
            if (!angka || isNaN(parseFloat(angka)) || parseFloat(angka) === 0) {
                return "Rp 0";
            }
            // Langsung parsing angkanya karena dari backend sudah berupa Number murni
            let number = parseFloat(angka);
            return "Rp " + new Intl.NumberFormat('id-ID', { 
                minimumFractionDigits: 0,
                maximumFractionDigits: 0 
            }).format(number);
        }

function renderDokumenSection(judul, linkString, tipeInput, idx, tglValue, adaDokumen) {
    const tileFoto = tipeInput === 'serahTerima' || tipeInput === 'monitoring';
    let linksHtml = '';
    let jumlahBerkas = 0;

    if (linkString && linkString !== '-' && linkString.trim() !== '') {
        const urls = linkString.split(',').map(u => u.trim()).filter(u => u);

        if (urls.length > 0) {
            jumlahBerkas = urls.length;
            let fileButtons = '';
            let imageGrid = '';

            urls.forEach((url, i) => {
                const isFile = url.toLowerCase().match(/\.(pdf|doc|docx|xls|xlsx)$/i) || url.toLowerCase().includes('format=pdf');

                if (isFile) {
                    fileButtons += `
                        <a href="${url}" target="_blank" class="rkd-berkas-taut" title="Buka File ke-${i+1}">
                            <span class="material-symbols-outlined">description</span> File ${i + 1}
                        </a>`;
                } else {
                    const displaySrc = getDriveImgUrl(url);

                    // --- pelacak link asli, untuk cadangan bila gambar gagal ---
                    let fileId = "";
                    const matchSlash = url.match(/\/d\/([a-zA-Z0-9_-]+)/);
                    if (matchSlash && matchSlash[1]) fileId = matchSlash[1];
                    else {
                        const matchParam = url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
                        if (matchParam && matchParam[1]) fileId = matchParam[1];
                    }
                    const fallbackUrl = fileId ? `https://drive.google.com/uc?export=view&id=${fileId}` : 'https://upload.wikimedia.org/wikipedia/commons/8/87/PDF_file_icon.svg';

                    imageGrid += `
                        <div onclick="openImagePreview('${url}')" class="rkd-foto" title="Lihat Dokumen ${i+1}">
                            <span class="material-symbols-outlined rkd-foto-latar">image</span>
                            <img src="${displaySrc}" class="opacity-0" alt="Dokumen ${i + 1}" loading="lazy"
                                 onload="this.classList.remove('opacity-0')"
                                 onerror="if(this.getAttribute('data-fallback')==='true'){this.onerror=null; this.src='https://upload.wikimedia.org/wikipedia/commons/8/87/PDF_file_icon.svg'; this.classList.remove('opacity-0'); this.classList.add('rkd-foto-ikon');}else{this.setAttribute('data-fallback','true'); this.src='${fallbackUrl}'; this.classList.remove('opacity-0');}">
                            <span class="material-symbols-outlined rkd-foto-lihat">visibility</span>
                        </div>`;
                }
            });

            /* kotak Tambah ikut di dalam kisi, jadi tidak perlu alat unggah
               yang selalu terpampang di bawahnya */
            if (imageGrid !== '' && isLoggedIn) imageGrid += `
                        <div class="rkd-foto rkd-foto-tambah" onclick="document.getElementById('file-${tipeInput}-input').click()">
                            <span class="material-symbols-outlined">add_a_photo</span><span>Tambah</span>
                        </div>`;
            if (imageGrid !== '') linksHtml += `<div class="rkd-galeri">${imageGrid}</div>`;
            if (fileButtons !== '') linksHtml += `<div class="rkd-berkas-daftar">${fileButtons}</div>`;
        }
    }

    /* Tidak ada lagi tombol cetak di tile ini. Dokumen yang dulu
       dihasilkannya sebenarnya LAMPIRAN FOTO (template servernya
       memakai penanda <<FOTO 1>>..<<FOTO 8>>), dan sekarang tempatnya
       di menu Cetak Laporan - sebagai submenu di bawah dokumen yang
       dilampirinya, supaya satu tempat saja untuk semua cetakan. */
    const cetakBtnHtml = '';

    /* Belum ada foto: satu garis, bukan kotak pemilih berkas sebesar kartu. */
    const stripHtml = (isLoggedIn && jumlahBerkas === 0) ? `
        <button type="button" class="rkd-foto-strip" onclick="document.getElementById('file-${tipeInput}-input').click()">
            <span class="material-symbols-outlined">add_a_photo</span>Tambah foto<i>JPG/PNG</i></button>` : '';

    /* Alat unggah terlipat - hanya terbuka selagi berkasnya dikirim, untuk
       menunjukkan progres (dan untuk mencoba lagi kalau gagal). */
    const uploadHtml = isLoggedIn ? `
        <div class="rkd-unggah" id="unggah-${tipeInput}-blok" hidden>
            <label class="rkd-pilih">
                <input type="file" id="file-${tipeInput}-input"
                       accept="${(tipeInput === 'serahTerima' || tipeInput === 'monitoring') ? 'image/png, image/jpeg, image/jpg' : '.pdf,.jpg,.jpeg,.png'}"
                       multiple class="rkd-file rkd-file-tersembunyi" onchange="rkTahapPilih(this, '${tipeInput}', '${idx}')">
                <span class="material-symbols-outlined">attach_file</span>
                <span class="rkd-pilih-teks"><b data-kosong="${tileFoto ? 'Pilih foto' : 'Pilih berkas'}">${tileFoto ? 'Pilih foto' : 'Pilih berkas'}</b><s data-kosong="${(tipeInput === 'serahTerima' || tipeInput === 'monitoring') ? 'Foto JPG atau PNG' : 'PDF atau foto'}">${(tipeInput === 'serahTerima' || tipeInput === 'monitoring') ? 'Foto JPG atau PNG' : 'PDF atau foto'}</s></span>
            </label>
            <div class="rkd-tombol-baris kiri">
                <button id="upload-${tipeInput}-btn" onclick="handleSidebarUpload('${tipeInput}', '${idx}')" class="rkd-tombol-garis">
                    <span class="material-symbols-outlined">cloud_upload</span> Unggah
                </button>
            </div>
        </div>
    ` : '';

    // Berkas serah terima/monitoring sudah ada tapi tanggalnya belum diisi: laporan
    // bulanan tidak bisa mencatat kapan tahap itu terjadi, jadi diingatkan di sini.
    const tglKosong = (tipeInput === 'serahTerima' || tipeInput === 'monitoring') && (jumlahBerkas > 0 || !!adaDokumen) && !tglValue;
    let dateInputHtml = '';
    if (tipeInput === 'serahTerima' || tipeInput === 'monitoring') {
        const labelTgl = tipeInput === 'serahTerima' ? 'Tgl. Serah Terima' : 'Tgl. Monitoring';
        const colNameTgl = tipeInput === 'serahTerima' ? 'Tanggal Serah Terima' : 'Tanggal Monitoring';
        dateInputHtml = `
            <label class="rkd-tanggal${tglKosong ? ' rkd-tanggal-kosong' : ''}">
                <span class="rkd-label">${labelTgl}</span>
                <input type="date" id="input-tgl-${tipeInput}" value="${tglValue || ''}"
                       onchange="if (this.value) this.closest('.rkd-tanggal').classList.remove('rkd-tanggal-kosong', 'rkd-tanggal-sorot'); updateTanggalKeDatabase('${colNameTgl}', this.value, '${idx}')" class="rkd-input">
                <em class="rkd-tgl-peringatan"><span class="material-symbols-outlined">info</span>Dipakai laporan bulanan untuk mencatat kapan ${tipeInput === 'serahTerima' ? 'bantuan diserahkan' : 'monitoring dilakukan'}.</em>
            </label>`;
    }

    /* Dikembalikan sebagai bagian, bukan tile utuh: pembungkusnya kini
       renderTahapanBantuan, yang menaruh dua tahap ini dalam satu tile. */
    return {
        judul: judul,
        jumlah: jumlahBerkas,
        tglKosong: tglKosong,
        isi: `${dateInputHtml}${linksHtml}${stripHtml}${cetakBtnHtml}${uploadHtml}`
    };
}

/* ── Linimasa Penanganan ───────────────────────────────────────────────
   Tahapnya TIDAK dihitung ulang di sini: dipakai rkLaporanBulanan.tahapan,
   aturan yang persis sama dengan laporan bulanan - supaya layar dan kertas
   tidak pernah bercerita beda. Yang dihitung sendiri cuma selisih harinya,
   untuk label jarak antar tahap.
   Perintah Pengiriman sengaja BUKAN tahap tersendiri: di data ia tidak punya
   tanggal sendiri (hanya noSuratPengiriman; tanggalnya menumpang
   tglSerahTerima), jadi tidak bisa ditempatkan di garis waktu.
   ──────────────────────────────────────────────────────────────────── */
function renderLinimasa(data) {
    if (!checkIsDibantu(data)) return '';
    const T = window.rkLaporanBulanan && rkLaporanBulanan.tahapan;
    if (typeof T !== 'function') return '';
    let t;
    try { t = T(data); } catch (e) { return ''; }
    if (!t) return '';

    const esc = function (v) {
        return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    };
    const isi = function (v) {
        return v !== undefined && v !== null && String(v).trim() !== '' && String(v).trim() !== '-';
    };
    const BATAS = (window.rkTunggakan && rkTunggakan.BATAS) || 30;
    const hariAntara = function (a, b) {
        const x = new Date(a.getFullYear(), a.getMonth(), a.getDate());
        const y = new Date(b.getFullYear(), b.getMonth(), b.getDate());
        return Math.round((y - x) / 864e5);
    };
    const nFoto = function (v) {
        try {
            if (window.rkDokJitupasna && rkDokJitupasna.alat && rkDokJitupasna.alat.daftarFoto)
                return rkDokJitupasna.alat.daftarFoto(v).length;
        } catch (e) {}
        if (Array.isArray(v)) return v.filter(Boolean).length;
        if (!isi(v)) return 0;
        return String(v).split(',').map(function (x) { return x.trim(); }).filter(Boolean).length;
    };
    const tglHtml = function (d) {
        if (!d || isNaN(d)) return '<div class="rkl-tgl kosong">&mdash;</div>';
        return '<div class="rkl-tgl">' +
            esc(d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })) +
            '<i>' + d.getFullYear() + '</i></div>';
    };
    /* Tahap yang tidak akan pernah terjadi ("Tidak diperlukan", "Belum",
       "Tanpa bantuan") tidak diberi lencana foto sama sekali: menagih
       foto untuk tahap yang memang ditiadakan cuma jadi kuning palsu. */
    const cipFoto = function (n, k) {
        if (k === 'lewat') return '';
        return n ? '<span class="rkl-cip">' + n + ' foto</span>'
                 : '<span class="rkl-cip kosong">Belum ada foto</span>';
    };
    /* k: selesai | tunggu | telat | lewat. "telat" tidak datang dari
       tahapan() - ditambahkan di sini saat menunggunya melewati BATAS. */
    /* Lencana foto didorong ke tepi kanan baris, sebaris dengan judulnya -
       bukan ditaruh di bawahnya. Kalau ditumpuk, setengah lebar panel
       menganggur sementara tilenya makin tinggi. */
    const baris = function (k, d, judul, ket, cip, akhir) {
        return '<div class="rkl-baris">' + tglHtml(d) +
            '<div class="rkl-rel ' + k + '"><b></b>' + (akhir ? '' : '<i></i>') + '</div>' +
            '<div class="rkl-isi ' + k + '">' +
            '<div class="rkl-kep"><b>' + esc(judul) + '</b>' + (cip || '') + '</div>' +
            (isi(ket) ? '<em>' + esc(ket) + '</em>' : '') + '</div></div>';
    };
    const sela = function (k, teks) {
        return '<div class="rkl-sela ' + k + '"><div></div>' +
            '<div class="rkl-rel ' + k + '"><i></i></div>' +
            '<span>' + esc(teks || '') + '</span></div>';
    };
    /* satu ruas: sudah lewat berapa hari, atau sudah berjalan berapa hari */
    const ruas = function (langkah, dari, sampai) {
        if (langkah.k === 'selesai' && dari && sampai) {
            const n = hariAntara(dari, sampai);
            return { k: 'selesai', hari: n, teks: n + ' hari' };
        }
        if (langkah.k === 'tunggu' && dari) {
            const h = hariAntara(dari, new Date());
            return { k: h > BATAS ? 'telat' : 'tunggu', hari: h,
                teks: h + ' hari berjalan' + (h > BATAS ? ' \u00b7 lewat batas ' + BATAS + ' hari' : '') };
        }
        return { k: 'lewat', hari: null, teks: '' };
    };
    /* bulatan & judul ikut memerah kalau ruas sebelumnya sudah lewat batas */
    const kBaris = function (langkah, kRuas) {
        return langkah.k === 'tunggu' && kRuas === 'telat' ? 'telat' : langkah.k;
    };
    /* Keterangan baris hanya memuat yang BELUM disebut ruas di atasnya.
       tahapan() mengisi ket dengan "13 hari setelah pengkajian" dan
       "menunggu 23 hari" - dua-duanya sudah tertulis di ruas, jadi kalau
       diteruskan apa adanya tiap angka tercetak dua kali.
       Yang tersisa dan memang perlu: nomor surat, dan alasan kenapa suatu
       tahap tidak punya tanggal ("tanggal tidak dicatat", "tanggal perlu
       dicek", "diserahkan saat pengkajian"). Ketiganya persis kasus
       k === 'selesai' tanpa tanggal. */
    const ketBaris = function (langkah, tgl, nomor) {
        if (langkah.k === 'lewat') return langkah.ket;
        if (langkah.k === 'tunggu') return '';
        if (!tgl) return langkah.ket;
        return isi(nomor) ? 'B.A. ' + nomor : '';
    };

    const r1 = ruas(t.serah, t.kaji, t.serahTgl);
    const r2 = ruas(t.mon, t.serahTgl, t.monTgl);
    const nomorSerah = t.terpal ? data.noBATerpal : data.noBAPenyerahan;
    const fotoSerah = data.fotoSerahTerima !== undefined ? data.fotoSerahTerima : data.linkSerahTerima;
    const fotoMon = data.fotoMonitoring !== undefined ? data.fotoMonitoring : data.linkMonitoring;

    /* Lencana kepala diturunkan dari LANGKAH yang digambar di bawahnya,
       bukan dari rkTunggakan. Keduanya memakai penanda yang berbeda -
       rkTunggakan membaca tautan berkas (linkSerahTerima), tahapan()
       membaca tanggal - jadi pada laporan yang tanggalnya terisi tapi
       berkasnya belum diunggah, kepala bisa berkata "belum disalurkan"
       sementara barisnya sudah menunjukkan tanggal serah terima.
       Kelas warnanya tetap yang sudah dipakai di seluruh aplikasi
       (salur = merah, monitor = emas), supaya senada dengan penanda peta
       dan daftar kerja. */
    const stat = t.serah.k === 'tunggu' ? 'salur'
               : t.mon.k === 'tunggu' ? 'monitor' : 'tuntas';
    let cip = '<span class="rkd-cip tuntas">Tuntas</span>';
    if (stat === 'salur')
        cip = '<span class="rkd-cip salur">Belum disalurkan' +
            (r1.hari === null ? '' : ' &middot; ' + r1.hari + ' hari') + '</span>';
    else if (stat === 'monitor')
        cip = '<span class="rkd-cip monitor">Menunggu monitoring' +
            (r2.hari === null ? '' : ' &middot; ' + r2.hari + ' hari') + '</span>';

    return '<section class="rkd-bagian">' +
        '<header class="rkd-bagian-kep">' +
            '<span class="material-symbols-outlined">timeline</span>' +
            '<h4>Linimasa Penanganan</h4>' +
            '<div class="rkd-aksi">' + cip + '</div>' +
        '</header>' +
        '<div class="rkl">' +
            baris('selesai', t.kaji, 'Pengkajian',
                [data.bencana, data.kerusakan].filter(isi).join(' \u00b7 '),
                cipFoto(nFoto(data.photos))) +
            sela(r1.k, r1.teks) +
            baris(kBaris(t.serah, r1.k), t.serahTgl,
                t.serah.k === 'selesai' ? 'Serah terima bantuan' : t.serah.teks,
                ketBaris(t.serah, t.serahTgl, nomorSerah),
                cipFoto(nFoto(fotoSerah), t.serah.k)) +
            sela(r2.k, r2.teks) +
            baris(kBaris(t.mon, r2.k), t.monTgl,
                t.mon.k === 'selesai' ? 'Monitoring' : t.mon.teks,
                ketBaris(t.mon, t.monTgl, null),
                cipFoto(nFoto(fotoMon), t.mon.k), true) +
        '</div>' +
    '</section>';
}

/* Tahap mana yang sedang dibuka, per laporan - supaya pilihannya tidak
   terlempar balik setiap kali panel digambar ulang sesudah unggah. */
const rkTahapAktif = {};

/* Tile "Tahapan Bantuan": serah terima dan monitoring adalah dua tahap
   berurut dari satu bantuan yang sama, dan dua tanggalnya sama-sama dipakai
   laporan bulanan. Dulu keduanya jadi dua tile kembar yang masing-masing
   memakan satu kartu penuh walau belum ada isinya. */
function renderTahapanBantuan(data) {
    if (!checkIsDibantu(data)) return '';
    const escA = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
    const tahap = [{ k: 'serahTerima', judul: 'Serah Terima',
        link: data.fotoSerahTerima !== undefined ? data.fotoSerahTerima : data.linkSerahTerima,
        tgl: data.tglSerahTerima, dok: rkAdaTautan(data.linkDokSerahTerima) }];
    // bantuan yang hanya terpal tidak dimonitor
    if (!checkIsOnlyTerpal(data)) tahap.push({ k: 'monitoring', judul: 'Monitoring',
        link: data.fotoMonitoring !== undefined ? data.fotoMonitoring : data.linkMonitoring,
        tgl: data.tglMonitoring, dok: rkAdaTautan(data.linkDokMonitoring) });
    let total = 0;
    tahap.forEach(function (t) {
        const r = renderDokumenSection(t.judul, t.link, t.k, data.idx, t.tgl, t.dok);
        t.isi = r.isi; t.jumlah = r.jumlah; t.tglKosong = r.tglKosong;
        total += r.jumlah;
    });
    const idx = String(data.idx);
    let aktif = rkTahapAktif[idx];
    if (!tahap.some(function (t) { return t.k === aktif; })) {
        aktif = (tahap.filter(function (t) { return t.jumlah; })[0] || tahap[0]).k;
    }
    rkTahapAktif[idx] = aktif;
    /* Tanda kuning di tab: tanpa ini, tanggal yang belum diisi di tahap
       sebelah tidak akan terlihat sama sekali selama tabnya tidak dibuka. */
    const tab = tahap.length > 1
        ? '<div class="rkd-galtab rkd-tahaptab" role="tablist">' + tahap.map(function (t) {
            return '<button type="button" role="tab" data-tahap="' + t.k + '"' +
                ' aria-selected="' + (t.k === aktif ? 'true' : 'false') + '"' +
                ' class="' + (t.k === aktif ? 'pilih' : '') + (t.tglKosong ? ' perlu' : '') + '"' +
                (t.tglKosong ? ' title="Tanggalnya belum diisi"' : '') +
                ' onclick="rkTahapTab(this)"><b>' + escA(t.judul) + '</b><s>' +
                (t.jumlah ? t.jumlah + ' foto' : 'Belum ada') + '</s></button>';
          }).join('') + '</div>'
        : '';
    return '<div class="rkd-dok rkd-tahapan' + (total ? ' ada' : '') + '" data-idx="' + escA(data.idx) + '">' +
        '<div class="rkd-dok-kep"><span class="material-symbols-outlined">volunteer_activism</span>' +
            '<b>' + (tahap.length > 1 ? 'Tahapan Bantuan' : escA(tahap[0].judul)) + '</b>' +
            (total ? '<span class="rkd-cip tuntas">' + total + ' foto</span>'
                   : '<span class="rkd-cip kosong">Belum ada</span>') + '</div>' +
        tab +
        tahap.map(function (t) {
            return '<div class="rkd-tahap-isi" data-tahap="' + t.k + '"' + (t.k === aktif ? '' : ' hidden') + '>' +
                t.isi + '</div>';
        }).join('') +
    '</div>';
}

/* Pindah tahap. Isinya tidak dibuang, hanya disembunyikan: kotak tanggal
   dan pemilih berkas tahap sebelah tetap dicari lewat id oleh
   handleSidebarUpload dan jalur penyegaran sesudah unggah. */
function rkTahapTab(tombol) {
    const tile = tombol.closest('.rkd-tahapan');
    if (!tile) return;
    const k = tombol.getAttribute('data-tahap');
    rkTahapAktif[String(tile.getAttribute('data-idx'))] = k;
    tile.querySelectorAll('.rkd-galtab button').forEach(function (b) {
        const on = b === tombol;
        b.classList.toggle('pilih', on);
        b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    tile.querySelectorAll('.rkd-tahap-isi').forEach(function (d) {
        d.hidden = d.getAttribute('data-tahap') !== k;
    });
}

/* Foto sudah dipilih: langsung dikirim, sama seperti tile Foto dan tile
   Dokumen. Lembar unggahnya dibuka supaya progresnya terlihat, lalu
   ditutup lagi kalau berhasil. */
async function rkTahapPilih(inp, tipe, idx) {
    if (typeof rkPilihBerkas === 'function') rkPilihBerkas(inp);
    if (!inp.files || !inp.files.length) return;
    rkTahapAktif[String(idx)] = tipe;
    const blok = document.getElementById('unggah-' + tipe + '-blok');
    if (blok) {
        blok.hidden = false;
        try { blok.scrollIntoView({ block: 'nearest' }); } catch (e) {}
    }
    await handleSidebarUpload(tipe, idx);
    const f = document.getElementById('file-' + tipe + '-input');
    const sisa = f && f.files ? f.files.length : 0;
    const blok2 = document.getElementById('unggah-' + tipe + '-blok');
    if (blok2 && !sisa) blok2.hidden = true;
}

const rkAdaTautan = function (v) { return !!v && v !== '-' && String(v).trim() !== ''; };

/* Menyaring daftar material di mode Edit. Barisnya hanya DISEMBUNYIKAN,
   tidak dibuang: kotak angkanya dibaca lagi lewat id saat disimpan, jadi
   material yang sedang tersaring tidak boleh ikut hilang dari DOM. */
function rkBantuanCari(inp) {
    const blok = inp.closest('[id^="edit-bantuan-"]');
    if (!blok) return;
    const cari = String(inp.value || '').trim().toLowerCase();
    let cocok = 0;
    blok.querySelectorAll('.rkd-isi-bantuan').forEach(function (baris) {
        const nama = (baris.querySelector('.rkd-isi-nama b') || {}).textContent || '';
        const ada = !cari || nama.toLowerCase().indexOf(cari) >= 0;
        baris.classList.toggle('rkbt-sembunyi', !ada);
        if (ada) cocok++;
    });
    const nihil = blok.querySelector('.rkbt-nihil');
    if (nihil) nihil.hidden = cocok > 0;
}

/* Tile "Dokumen": satu tempat untuk semua dokumen laporan - disposisi, dokumen
   serah terima, dan dokumen monitoring (PDF atau foto berita acara). Foto serah
   terima & monitoring punya tile-nya sendiri. */
function renderDokumenGabungan(data) {
    const dibantu = checkIsDibantu(data);
    /* taksiap = kuncinya tidak ada sama sekali pada data dari server, bukan
       sekadar kosong. Bedanya penting: kosong berarti belum diunggah,
       tidak ada berarti server tidak bisa menjawab. */
    const taksiap = function (k) { return !(k in data); };
    const jenis = [{ k: 'disposisi', judul: 'Laporan Kejadian', ikon: 'task', link: data.linkDisposisi, taksiap: taksiap('linkDisposisi') }];
    if (dibantu) {
        jenis.push({ k: 'serahTerima', judul: 'Serah Terima', ikon: 'handshake', link: data.linkDokSerahTerima, tgl: data.tglSerahTerima, taksiap: taksiap('linkDokSerahTerima') });
        // bantuan yang hanya terpal tidak dimonitor - kecuali dokumennya terlanjur ada
        if (!checkIsOnlyTerpal(data) || rkAdaTautan(data.linkDokMonitoring)) jenis.push({ k: 'monitoring', judul: 'Monitoring', ikon: 'fact_check', link: data.linkDokMonitoring, tgl: data.tglMonitoring, taksiap: taksiap('linkDokMonitoring') });
    }
    const pecah = function (v) { return rkAdaTautan(v) ? String(v).split(',').map(function (x) { return x.trim(); }).filter(Boolean) : []; };
    const escA = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
    /* tanggal hanya ditampilkan kalau memang tercatat - tidak dikarang */
    const tglRapi = function (v) {
        if (!v || String(v).trim() === '' || String(v).trim() === '-') return '';
        try { const d = new Date(v); if (!isNaN(d)) return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) {}
        return '';
    };
    let total = 0;
    const baris = jenis.map(function (j) {
        const urls = pecah(j.link);
        const nyata = urls.filter(function (u) { return u !== 'tersembunyi'; });
        total += urls.length;
        let sub, kelasSub = '', isi = '';
        if (j.taksiap) { sub = 'Server belum siap'; kelasSub = ' taksiap'; }
        else if (!urls.length) sub = 'Belum ada';
        else if (!nyata.length) sub = urls.length + ' berkas · khusus petugas';
        else {
            const tgl = tglRapi(j.tgl);
            sub = urls.length + ' berkas' + (tgl ? ' · ' + tgl : '');
            isi = nyata.map(function (u, i) {
                const pdf = /\.(pdf|docx?|xlsx?)$/i.test(u) || /format=pdf/i.test(u);
                return '<a href="' + escA(u) + '" target="_blank" rel="noopener" class="rkd-berkas-taut" title="Buka ' + escA(j.judul.toLowerCase()) + ' ' + (i + 1) + '">' +
                    '<span class="material-symbols-outlined">' + (pdf ? 'description' : 'image') + '</span> ' + (nyata.length > 2 ? (i + 1) : 'Berkas ' + (i + 1)) + '</a>';
            }).join('');
        }
        const tombol = isLoggedIn
            ? '<button type="button" class="rkd-dokj-ikon" title="Unggah ' + escA(j.judul.toLowerCase()) + '" onclick="rkDokUnggah(\'' + j.k + '\')">' +
                '<span class="material-symbols-outlined">' + (urls.length ? 'add' : 'upload') + '</span></button>'
            : '';
        return '<div class="rkd-dokj-baris' + (urls.length ? '' : ' kosong') + (isi ? ' berisi' : '') + '" data-jenis="' + escA(j.k) + '">' +
            '<span class="material-symbols-outlined rkd-dokj-ik">' + j.ikon + '</span>' +
            '<span class="rkd-dokj-tk"><b>' + escA(j.judul) + '</b><s class="' + kelasSub.trim() + '">' + escA(sub) + '</s></span>' +
            tombol + (isi ? '<span class="rkd-dokj-isi">' + isi + '</span>' : '') +
        '</div>';
    }).join('');
    /* Alat unggah dilipat: dulu pemilih jenis, pemilih berkas, dan tombolnya
       selalu terpampang walau berkasnya sudah ada. */
    /* Alat unggah: tidak ada lembar sama sekali lagi. Radio jenis dan
       pemilih berkas tinggal mesinnya saja - disembunyikan - dan
       kemajuannya ditulis di pita kaki kartu. Dulu lembarnya tiga blok
       bertumpuk di tengah tile: daftar barisnya terdorong ke bawah, dan
       tulisannya saling mengulang ("siap diunggah" padahal sudah
       "Mengunggah"). */
    const unggah = isLoggedIn ?
        '<div class="rkd-jenis-simpan" hidden>' +
            jenis.map(function (j, i) {
                return '<input type="radio" name="jenis-dokumen" value="' + j.k + '" data-judul="' + escA(j.judul) + '"' + (i === 0 ? ' checked' : '') + '>';
            }).join('') +
            '<input type="file" id="file-dokumen-input" accept=".pdf,.jpg,.jpeg,.png" multiple class="rkd-file rkd-file-tersembunyi" onchange="rkDokPilih(this, \'' + escA(data.idx) + '\')">' +
        '</div>' +
        '<div class="rkd-dok-kaki" id="rkd-dok-kaki" hidden role="status" aria-live="polite">' +
            '<span class="material-symbols-outlined rkd-dokkaki-ik">cloud_upload</span>' +
            '<span class="rkd-dokkaki-tk">' +
                '<button type="button" id="upload-dokumen-btn" class="rkd-dokkaki-pro" onclick="handleSidebarUpload(\'dokumen\', \'' + escA(data.idx) + '\')">Menyiapkan&hellip;</button>' +
                '<s id="rkd-dokkaki-nama"></s>' +
            '</span>' +
        '</div>' : '';
    const belumSiap = jenis.filter(function (j) { return j.taksiap; }).map(function (j) { return j.judul; });
    const catatan = belumSiap.length
        ? '<p class="rkd-dokj-catatan"><span class="material-symbols-outlined">sync_problem</span>' +
            '<span><b>' + escA(belumSiap.join(' & ')) + '</b> belum tampil sampai server di-deploy ulang ' +
            '(Deploy &rarr; New version).</span></p>'
        : '';
    return '<div class="rkd-dok' + (total ? ' ada' : '') + '">' +
        '<div class="rkd-dok-kep"><span class="material-symbols-outlined">folder_managed</span><b>Dokumen</b>' +
            (total ? '<span class="rkd-cip tuntas">' + total + ' berkas</span>' : '<span class="rkd-cip kosong">Belum ada</span>') + '</div>' +
        '<div class="rkd-dokj-daftar">' + baris + '</div>' +
        catatan +
        unggah +
    '</div>';
}

/* Menandai jenis dokumen yang dituju lalu membuka pemilih berkas - jadi
   petugas tidak bisa salah memilih jenis seperti dulu. Pemilihnya sendiri
   tidak terlihat; yang tampak cuma pita kaki waktu berkasnya dikirim. */
function rkDokUnggah(jenisK) {
    const cari = '#sidebar input[name="jenis-dokumen"]';
    const r = jenisK
        ? document.querySelector(cari + '[value="' + jenisK + '"]')
        : document.querySelector(cari + ':checked');
    if (r) r.checked = true;
    const f = document.getElementById('file-dokumen-input');
    if (f) { try { f.click(); } catch (e) {} }
}

/* Berkas sudah dipilih: langsung dikirim, sama seperti tombol Tambah di
   tile Foto. Yang terlihat cuma dua: pita di kaki kartu Dokumen, dan
   titik berdenyut di baris jenis yang bersangkutan. Daftar barisnya
   sendiri tidak bergeser sama sekali selagi berkas dikirim. */
async function rkDokPilih(inp, idx) {
    if (!inp.files || !inp.files.length) return;
    const kaki = document.getElementById('rkd-dok-kaki');
    const nama = document.getElementById('rkd-dokkaki-nama');
    const r = document.querySelector('#sidebar input[name="jenis-dokumen"]:checked');
    const baris = r ? document.querySelector('.rkd-dokj-baris[data-jenis="' + r.value + '"]') : null;
    if (nama) nama.textContent = Array.prototype.map.call(inp.files, function (x) { return x.name; }).join(', ');
    if (kaki) {
        kaki.hidden = false;
        try { kaki.scrollIntoView({ block: 'nearest' }); } catch (e) {}
    }
    if (baris) baris.classList.add('mengirim');
    try {
        await handleSidebarUpload('dokumen', idx);
    } finally {
        /* Apa pun hasilnya pita ditutup dan berkasnya dilepas: kalau
           dibiarkan menempel, berkas yang sama bisa ikut terkirim ke
           jenis lain waktu tombol + berikutnya ditekan. */
        if (kaki) kaki.hidden = true;
        if (baris) baris.classList.remove('mengirim');
        const f = document.getElementById('file-dokumen-input');
        if (f && f.files && f.files.length) { try { f.value = ''; } catch (e) {} }
    }
}

function getDriveImgUrl(url) {
            if (!url) return "";
            let fileId = "";
            const matchSlash = url.match(/\/d\/([a-zA-Z0-9_-]+)/);
            if (matchSlash && matchSlash[1]) {
                fileId = matchSlash[1];
            } 
            else {
                const matchParam = url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
                if (matchParam && matchParam[1]) {
                    fileId = matchParam[1];
                }
            }

            if (fileId) {
                return `https://drive.google.com/thumbnail?id=${fileId}&sz=s1000`;
            }

            return url;
        }

function openImagePreview(originalUrl) {
    const modal = document.getElementById('image-preview-modal');
    const img = document.getElementById('preview-image-element');
    const driveLink = document.getElementById('preview-drive-link');
    
    if (!originalUrl) return;
    let displaySrc = getDriveImgUrl(originalUrl);
    if (displaySrc.includes("google.com/thumbnail")) {
        displaySrc = displaySrc.replace("sz=s1000", "sz=s3000");
    }

    img.src = ""; 
    img.classList.remove('scale-100', 'p-10');
    img.classList.add('scale-95');
    img.setAttribute('data-fallback', 'false'); // Reset pelacak error
    modal.classList.remove('hidden');
    
    let fileId = "";
    const matchSlash = originalUrl.match(/\/d\/([a-zA-Z0-9_-]+)/);
    if (matchSlash && matchSlash[1]) fileId = matchSlash[1];
    else {
        const matchParam = originalUrl.match(/[?&]id=([a-zA-Z0-9_-]+)/);
        if (matchParam && matchParam[1]) fileId = matchParam[1];
    }
    
    // --- LOGIKA ONERROR UNTUK MODAL POP-UP ---
    img.onerror = function() {
        if(this.getAttribute('data-fallback') === 'true') {
            this.onerror = null;
            this.src = 'https://upload.wikimedia.org/wikipedia/commons/8/87/PDF_file_icon.svg';
            this.classList.add('p-10');
        } else {
            this.setAttribute('data-fallback', 'true');
            this.src = fileId ? 'https://drive.google.com/uc?export=view&id=' + fileId : 'https://upload.wikimedia.org/wikipedia/commons/8/87/PDF_file_icon.svg';
        }
    };

    img.src = displaySrc;
    img.onload = () => {
        img.classList.remove('scale-95');
        img.classList.add('scale-100');
    };
    
    if (driveLink) {
        driveLink.href = originalUrl;
    }
}

        function closeImagePreview() {
            const modal = document.getElementById('image-preview-modal');
            const img = document.getElementById('preview-image-element');
            img.classList.remove('scale-100');
            img.classList.add('scale-95');
            
            setTimeout(() => {
                modal.classList.add('hidden');
                img.src = ''; 
            }, 200);
        }

        document.addEventListener('keydown', function(event) {
            if (event.key === "Escape") {
                closeImagePreview();
            }
        });

        function openSidebarWithData(data) {
            // Panel detail bergaya Ruang Kendali. Setiap id, onclick, dan data-*
            // yang dipegang mode edit, penyimpan, unggah, dan modul Logistik
            // sama persis dengan versi sebelumnya - yang berubah hanya markup.
            const content = document.getElementById('sidebar-content');
            const sidebarTitle = document.getElementById('sidebar-title');
            const routeButton = document.getElementById('route-button-link');
            const downloadButton = document.getElementById('download-laporan-btn');
            const ikon = (n) => `<span class="material-symbols-outlined">${n}</span>`;
            const kepBagian = (ikonNama, judul, aksi) =>
                `<header class="rkd-bagian-kep">${ikon(ikonNama)}<h4>${judul}</h4>${aksi ? `<div class="rkd-aksi">${aksi}</div>` : ''}</header>`;

            // =========================================================
            // --- BANTUAN (bisa diedit) ---
            // =========================================================
            // Gabungan material yang sudah terisi di laporan ini + semua item
            // aktif di Inventori, supaya material baru bisa ditambahkan juga
            // ke laporan lama.
            const listBantuanKey = gabungMaterial(data.bantuan);

            /* Yang sudah terisi naik ke atas. Petugas hampir selalu datang
               untuk membetulkan angka yang sudah ada, bukan menyisir seluruh
               katalog dari awal. */
            const urutBantuan = listBantuanKey.slice().sort(function (a, b) {
                const pa = (parseFloat(data.bantuan && data.bantuan[a]) || 0) > 0 ? 0 : 1;
                const pb = (parseFloat(data.bantuan && data.bantuan[b]) || 0) > 0 ? 0 : 1;
                if (pa !== pb) return pa - pb;
                return a.localeCompare(b, 'id');
            });

            let viewBantuanHtml = '';
            let adaBantuan = false;
            let editBantuanHtml = '';
            /* nomor urut hanya untuk material yang benar-benar dikirim */
            let nomorBantuan = 0;

            for (const item of urutBantuan) {
                const jumlah = parseFloat(data.bantuan && data.bantuan[item]) || 0;
                const info = infoMaterial(item);

                if (jumlah > 0) {
                    adaBantuan = true;
                    nomorBantuan++;
                    viewBantuanHtml += `<div class="rkbt-baris"><span class="rkbt-no">${nomorBantuan}</span><span class="rkbt-nama" title="${item}">${item}</span><span class="rkbt-jml"><b>${jumlah.toLocaleString('id-ID')}</b>${info.satuan ? `<i>${info.satuan}</i>` : ''}</span></div>`;
                }

                /* Satu baris per material; yang berisi ditandai supaya terlihat
                   sekali lihat mana yang benar-benar dikirim. */
                /* Keadaan awal dihitung di sini juga, bukan diserahkan ke
                   skrip sesudah tergambar - supaya barnya sudah benar pada
                   bingkai pertama, tanpa kedip. */
                const bs = window.rkStokBaris ? rkStokBaris(jumlah, info) : { kelas: '', lebar: 0, bar: false, teks: (info.satuan || '&nbsp;') };
                editBantuanHtml += `
                <label class="rkd-isi-bantuan${jumlah > 0 ? ' terisi' : ''}${bs.kelas ? ' ' + bs.kelas : ''}"
                       data-ada="${info.ada ? 1 : 0}" data-stok="${info.ada ? info.stok : 0}" data-satuan="${(info.satuan || '').replace(/"/g, '&quot;')}">
                    <span class="rkb-atas">
                        <span class="rkd-isi-nama">
                            <b title="${item}">${item}</b>
                            <s>${bs.teks}</s>
                        </span>
                        <input type="number" min="0" inputmode="numeric" id="edit-bantuan-${data.idx}-${slugBantuan(item)}" value="${jumlah || ''}" placeholder="0" class="tanpa-spin rkd-input rkd-input-angka">
                    </span>
                    ${bs.bar ? `<i class="rkb-bar"><b style="width:${bs.lebar}%"></b></i>` : ''}
                </label>`;
            }

            if (!adaBantuan) viewBantuanHtml = '<p class="rkbt-kosong"><span class="material-symbols-outlined">inventory_2</span>Belum ada bantuan stimulan.</p>';
            else viewBantuanHtml = `<div class="rkbt-daftar">${viewBantuanHtml}</div>`;

            // Disunting lewat tombol Edit di Informasi Utama; disimpan oleh tombol Simpan di sana.
            const editBantuanBtn = '';

            const bantuanHtml = `
            <section class="rkd-bagian">
                ${kepBagian('local_shipping', 'Bantuan yang Dikirim', adaBantuan ? `<span class="rkd-cip tuntas">${nomorBantuan} jenis</span>` : '')}
                <div id="view-bantuan-${data.idx}">
                    ${viewBantuanHtml}
                    ${editBantuanBtn}
                </div>
                <div id="edit-bantuan-${data.idx}" class="hidden rkd-edit-blok">
                    <p class="rkbt-bantu"><span class="material-symbols-outlined">info</span>Isi 0 atau kosongkan untuk membatalkan material. Stok gudang menyesuaikan sendiri; garis tipis = bagian stok yang terpakai.</p>
                    <label class="rkbt-cari">
                        <span class="material-symbols-outlined">search</span>
                        <input type="search" class="rkbt-cari-isi" placeholder="Cari material…" aria-label="Cari material" oninput="rkBantuanCari(this)">
                    </label>
                    <div class="rkd-daftar-isi">${editBantuanHtml}</div>
                    <p class="rkbt-nihil" hidden>Tidak ada material yang cocok.</p>
                </div>
            </section>`;

            // =========================================================
            // --- REKOMENDASI PENANGANAN ---
            // =========================================================
            let rekVal = (data.rekomendasi && data.rekomendasi !== '-') ? data.rekomendasi : '';
            // Data dari Spreadsheet dipisah titik koma (;)
            let rekArray = rekVal ? rekVal.split(';').map(s => s.trim()).filter(Boolean) : [];

            let rekViewContent = '';
            if (rekArray.length > 0) {
                rekViewContent = `<ol class="rkd-nomor">${rekArray.map(r => `<li>${r}</li>`).join('')}</ol>`;
            } else {
                rekViewContent = `<p class="rkd-kosong">Belum ada rekomendasi yang diberikan.</p>`;
            }

            const barisRek = (nilai, nomor) => `
                    <div class="rek-input-row rkd-rek-baris">
                        <span class="rek-number">${nomor}</span>
                        <input type="text" value="${nilai}" class="rkd-input" placeholder="Ketik poin rekomendasi...">
                        <button onclick="this.parentElement.remove(); updateRekNumbers();" class="rkd-hapus" title="Hapus poin">${ikon('delete')}</button>
                    </div>`;
            const editInputsHtml = rekArray.length === 0
                ? barisRek('', '1.')
                : rekArray.map((r, i) => barisRek(String(r).replace(/"/g, '&quot;'), (i + 1) + '.')).join('');

            const rekomendasiHtml = `
                <section class="rkd-bagian">
                    ${kepBagian('lightbulb', 'Rekomendasi Penanganan')}
                    <div id="rekomendasi-view-container">
                        ${rekViewContent}
                    </div>
                    <div id="rekomendasi-edit-container" class="hidden rkd-edit-blok">
                        <div id="rek-input-wrapper">
                            ${editInputsHtml}
                        </div>
                        <button onclick="addRekInput()" class="rkd-taut">${ikon('add')} Tambah Poin</button>
                    </div>
                </section>
            `;

            // =========================================================
            // --- REGISTER NOMOR SURAT ---
            // =========================================================
            let regSuratHtml = '';

            // Hanya muncul jika korban menerima bantuan
            if (checkIsDibantu(data)) {
                let dptTerpal = false;
                let dptMaterialLain = false;

                if (data.bantuan) {
                    for (const [key, value] of Object.entries(data.bantuan)) {
                        if (parseFloat(value) > 0) {
                            if (key === 'Terpal 3x4m' || key === 'Terpal 5x6m') dptTerpal = true;
                            else dptMaterialLain = true;
                        }
                    }
                }

                /* Satu kartu per surat. Nama suratnya tidak lagi diawali "No."
                   - nomornya sendiri yang jadi isi kartu, jadi awalan itu cuma
                   mengulang. Nama kolom di spreadsheet TIDAK ikut berubah. */
                const adaNomor = function (v) {
                    return !(v === undefined || v === null || String(v).trim() === '' || String(v).trim() === '-');
                };
                const escSurat = function (v) {
                    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
                        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
                    });
                };
                const daftarSurat = [];
                // Dua surat awal HANYA JIKA dapat material selain terpal
                if (dptMaterialLain) {
                    daftarSurat.push({ nama: 'Perintah Pengiriman Bantuan', nilai: data.noSuratPengiriman, kolom: 'No. Surat Pengiriman', kunci: 'noSuratPengiriman' });
                    daftarSurat.push({ nama: 'B.A. Penyerahan Barang', nilai: data.noBAPenyerahan, kolom: 'No. B.A Penyerahan', kunci: 'noBAPenyerahan' });
                }
                // Surat ke-3 HANYA JIKA dapat terpal
                if (dptTerpal) {
                    daftarSurat.push({ nama: 'B.A. Penyerahan Terpal', nilai: data.noBATerpal, kolom: 'No. B.A Terpal', kunci: 'noBATerpal' });
                }
                const suratTerisi = daftarSurat.filter(function (x) { return adaNomor(x.nilai); }).length;
                const kartuSurat = daftarSurat.map(function (x) {
                    const ada = adaNomor(x.nilai);
                    return '<div class="rkreg-kartu' + (ada ? '' : ' kosong') + '">' +
                        createEditableField(data, x.nama, x.nilai, x.kolom, x.kunci, 'text', [], 'Belum ada') +
                        (ada
                            ? '<button type="button" class="rkreg-salin" title="Salin nomor ' + escSurat(x.nama.toLowerCase()) + '"' +
                                ' onclick="rkSalinNomor(this, \'' + escSurat(x.nilai) + '\')">' +
                                '<span class="material-symbols-outlined" aria-hidden="true">content_copy</span></button>'
                            : '') +
                    '</div>';
                }).join('');
                /* Kepala tile menyebut sudah berapa yang terisi - dulu harus
                   dibaca ketiganya dulu untuk tahu ada yang tertinggal. */
                const cipSurat = daftarSurat.length
                    ? '<span class="rkd-cip ' + (suratTerisi === daftarSurat.length ? 'tuntas' : 'monitor') + '">' +
                        suratTerisi + ' dari ' + daftarSurat.length + '</span>'
                    : '';

                regSuratHtml = `
                    <section class="rkd-bagian rkreg">
                        ${kepBagian('tag', 'Register Nomor Surat', cipSurat)}
                        <div class="rkd-kisi satu">
                            ${kartuSurat}
                        </div>
                    </section>
                `;
            }

            // =========================================================
            // --- PERSONIL (bisa diedit) ---
            // =========================================================
            let personilRaw = data.personil && data.personil !== '-' ? data.personil : '';
            let listPersonil = pisahPersonil(personilRaw);

            const inisial = (nama) => String(nama).replace(/[^A-Za-z\s]/g, ' ').trim().split(/\s+/)
                .filter(k => k.length > 1).slice(0, 2).map(k => k[0].toUpperCase()).join('') || '?';

            let personilViewContent = listPersonil.length > 0
                ? `<div class="rkd-orang-daftar">${listPersonil.map(p => `<div class="rkd-orang"><i>${inisial(p)}</i><span>${p}</span></div>`).join('')}</div>`
                : '<p class="rkd-kosong">Belum ada personil bertugas.</p>';

            // Disunting lewat tombol Edit di Informasi Utama; disimpan oleh tombol Simpan di sana.
            const editPersonilBtn = '';

            const personilHtml = `
            <section class="rkd-bagian">
                ${kepBagian('group', 'Personil Bertugas')}

                <div id="view-personil-${data.idx}">
                    ${personilViewContent}
                    ${editPersonilBtn}
                </div>

                <!-- Pilih dari nama yang pernah dipakai; nama yang memang belum
                     ada baru diketik sendiri - supaya tidak lahir ejaan kembar. -->
                <div id="edit-personil-${data.idx}" class="hidden rkd-edit-blok">
                    <input type="hidden" id="input-personil-${data.idx}" value="${escBantuan(personilRaw)}">

                    <p class="rkd-label">Personil terpilih</p>
                    <div id="chip-personil-${data.idx}" class="rkd-cip-daftar">${htmlChipPersonil(data.idx, listPersonil)}</div>

                    <div class="rkd-cari">
                        ${ikon('search')}
                        <input type="text" id="cari-personil-${data.idx}" autocomplete="off"
                               oninput="saringPersonil('${data.idx}')" onkeydown="ketikPersonil('${data.idx}', event)"
                               placeholder="Cari nama, atau ketik nama baru…" class="rkd-input">
                    </div>

                    <div id="daftar-personil-${data.idx}" class="rkd-pilihan">${htmlDaftarPersonil(data.idx, listPersonil, '')}</div>

                </div>
            </section>`;

            // =========================================================
            // --- DOKUMENTASI LAPANGAN ---
            // =========================================================
            // Foto kerusakan, KTP/KK, dan kegiatan - lihat blok FOTO TERPISAH
            let galleryHtml = rkGaleriFoto.html(data);

            // =========================================================
            // --- RUTE, WHATSAPP, CETAK ---
            // =========================================================
            const googleMapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${data.lat},${data.lng}`;

            /* Tombol WA tidak lagi melempar pesan pendek ke wa.me. Isinya
               dulu cuma nama, alamat, koordinat, dan daftar material -
               tanpa waktu kejadian, korban, kondisi terkini, pengkajian,
               maupun rekomendasi. Sekarang ia membuka penyusun laporan,
               yang teksnya ditinjau dulu baru disalin.

               Tetap <a>, bukan <button>: gaya ikonnya dan aturan
               penyamaran tamu sudah memegang #share-wa-btn apa adanya.
               onclick disetel sebagai properti, bukan addEventListener -
               blok ini jalan tiap kali panel dibuka, dan pendengar yang
               ditumpuk akan membuka dialognya berkali-kali. */
            const btnWA = document.getElementById('share-wa-btn');
            if (btnWA) {
                btnWA.setAttribute('href', '#');
                btnWA.removeAttribute('target');
                btnWA.title = 'Susun teks laporan WhatsApp';
                btnWA.setAttribute('aria-label', 'Susun teks laporan WhatsApp');
                btnWA.onclick = function (e) {
                    e.preventDefault();
                    try { rkWaLaporan.kirim(data.idx); }
                    catch (err) { console.error('[wa] buka:', err); }
                };
            }

            const btnCetakPdf = document.getElementById('btn-cetak-pdf');
            const btnReloadPdf = document.getElementById('btn-reload-pdf');
            const textCetak = document.getElementById('text-cetak-pdf');
            const iconCetak = document.getElementById('icon-cetak-pdf');

            if (btnCetakPdf) {
                /* Tombolnya tidak lagi mengerjakan satu dokumen, tapi membuka
                   daftar dokumen. Tombol putar yang dulu berdiri sendiri di
                   sampingnya dipensiunkan: dengan empat dokumen, "buat ulang"
                   tanpa menyebut dokumen mana jadi menyesatkan - sekarang
                   tombol itu ada di tiap baris menu. */
                textCetak.innerText = 'Cetak Laporan';
                iconCetak.innerText = 'print';
                btnCetakPdf.setAttribute('onclick', `rkMenuCetak.buka(this, ${data.idx})`);
                btnCetakPdf.setAttribute('aria-haspopup', 'menu');
                if (btnReloadPdf) btnReloadPdf.classList.add('hidden');
            }

            // =========================================================
            // --- KEPALA PANEL: jenis, wilayah, status alur ---
            // =========================================================
            sidebarTitle.innerText = data.nama || 'Detail Laporan';

            const mata = document.getElementById('rkd-mata');
            if (mata) {
                mata.textContent = [data.bencana, data.kec ? 'Kec. ' + data.kec : ''].filter(Boolean).join(' · ') || 'Detail laporan';
            }
            const statusEl = document.getElementById('rkd-status');
            if (statusEl) {
                const dibantu = checkIsDibantu(data);
                const hanyaTerpal = checkIsOnlyTerpal(data);
                let st = ['tuntas', 'Tuntas'];
                if (dibantu && !hanyaTerpal && !data.linkMonitoring) {
                    st = data.linkSerahTerima ? ['monitor', 'Menunggu monitoring'] : ['salur', 'Menunggu penyaluran'];
                }
                const waktu = (data.dateObj && !isNaN(data.dateObj))
                    ? data.dateObj.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }) + ' · ' +
                      data.dateObj.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
                    : (data.tanggalWaktu || '');
                statusEl.innerHTML = `<span class="rkd-cip ${st[0]}">${st[1]}</span>${waktu ? `<span class="rkd-waktu">${waktu}</span>` : ''}`;
            }

            // Satu tombol untuk membuka SELURUH kotak isian di panel ini
            // sekaligus, lalu menyimpannya dalam sekali kirim.
            const btnEditSemua = isLoggedIn ? `<button onclick="bukaEditSemua('${data.idx}')" class="rkd-tombol-garis kecil">${ikon('edit_note')} Edit</button>` : '';

            // Pilihan untuk dropdown edit
            const daftarBencana = ["Cuaca Ekstrem", "Banjir", "Kebakaran", "Gempa Bumi", "Gunung Meletus", "Tsunami", "Tanah Longsor", "Kegagalan Teknologi"];
            const daftarKecamatan = Object.keys(window.dataJember).sort();
            let daftarDesa = [];
            if (data.kec && window.dataJember[data.kec]) {
                daftarDesa = [...window.dataJember[data.kec]].sort();
            }

            // Tingkat kerusakan: titik warnanya sama dengan grafik di Reports
            const tingkatTeks = String(data.kerusakan || '').toLowerCase();
            const warnaTingkat = tingkatTeks.includes('berat') ? 'var(--rk-r3)'
                : tingkatTeks.includes('sedang') ? 'var(--rk-r2)'
                : tingkatTeks.includes('ringan') ? 'var(--rk-r1)' : 'var(--rk-sekat)';
            const bagianRusak = String(data.bagianRusak || '').split(',').map(s => s.trim()).filter(s => s && s !== '-');

            content.innerHTML = `
                <section class="rkd-rusak">
                    <div class="rkd-rusak-tingkat">
                        <s>Tingkat kerusakan</s>
                        <b><i style="background:${warnaTingkat}"></i>${data.kerusakan || '-'}</b>
                        <div class="rkd-rusak-bagian">${bagianRusak.length
                            ? bagianRusak.map(b => `<span>${b}</span>`).join('')
                            : '<em>Bagian rusak belum diisi</em>'}</div>
                    </div>
                    <div class="rkd-rusak-angka">
                        <div><s>Taksiran kerusakan</s><b>${formatRupiah(data.nilaiKerusakan)}</b></div>
                        <div><s>Taksiran kerugian</s><b>${formatRupiah(data.nilaiKerugian)}</b></div>
                    </div>
                </section>

                <section class="rkd-bagian">
                    ${kepBagian('badge', 'Informasi Utama', `<div id="bilah-edit-semua">${btnEditSemua}</div>`)}
                    <div class="rkd-kisi">
                        <div class="rkd-lebar">${createEditableField(data, 'Nama Kepala Keluarga', data.nama, 'Nama KK', 'nama', 'text')}</div>
                        ${createEditableField(data, 'Jalan/Dusun', data.jalandusun, 'Jalan/Dusun', 'jalandusun', 'text')}
                        ${createEditableField(data, 'Desa/Kelurahan', data.desakelurahan, 'Desa/Kelurahan', 'desakelurahan', 'select', daftarDesa)}
                        ${createEditableField(data, 'Kecamatan', data.kec, 'Kecamatan', 'kec', 'select', daftarKecamatan)}
                        ${createEditableField(data, 'Jenis Bencana', data.bencana, 'Jenis Bencana', 'bencana', 'select', daftarBencana)}
                        ${createEditableField(data, 'Jiwa Terdampak', data.jumlahKeluarga, 'Jumlah Keluarga', 'jumlahKeluarga', 'angka')}
                        <div class="rkd-saat-edit">${createEditableField(data, 'Taksiran Kerugian', data.nilaiKerugian, 'Nilai Kerugian (Rp)', 'nilaiKerugian', 'rupiah')}</div>
                        ${isLoggedIn ? '<div class="rkd-saat-edit">' + createEditableField(data, 'Latitude', data.lat, 'Latitude', 'lat', 'koordinat') + '</div>' : ''}
                        ${isLoggedIn ? '<div class="rkd-saat-edit">' + createEditableField(data, 'Longitude', data.lng, 'Longitude', 'lng', 'koordinat') + '</div>' : ''}
                        ${isLoggedIn && window.rkKalkulatorKerusakan ? '<div class="rkd-lebar rkd-saat-edit">' + rkKalkulatorKerusakan(data) + '</div>' : ''}
                        <div class="rkd-lebar">${createEditableField(data, 'Tanggal & Waktu Asesmen', data.tanggalWaktu, 'Timestamp', 'tanggalWaktu', 'datetime')}</div>
                        <div class="rkd-lebar">${createEditableField(data, 'Hasil Pengkajian Dampak', data.pengkajian, 'Pengkajian Dampak', 'pengkajian', 'textarea')}</div>
                    </div>
                </section>

                ${rekomendasiHtml}
                ${bantuanHtml}
                ${regSuratHtml}
                ${personilHtml}

                ${renderLinimasa(data)}

                <section class="rkd-bagian">
                    ${kepBagian('folder_open', 'Dokumen Administrasi')}
                    <div class="rkd-dok-daftar">
                        ${renderDokumenGabungan(data)}
                        ${renderTahapanBantuan(data)}
                    </div>
                </section>

                ${galleryHtml}

                ${isLoggedIn ? `
                <section class="rkd-bagian rkh-zona rkd-saat-edit">
                    <span class="rkh-teks"><b>Hapus laporan</b><s>Foto &amp; dokumen ke Sampah Drive, bantuan kembali ke stok</s></span>
                    <button type="button" class="rkh-picu" onclick="rkHapusLaporan.buka('${data.idx}')"><span class="material-symbols-outlined" aria-hidden="true">delete_forever</span>Hapus</button>
                </section>` : ''}
            `;

            // Panel yang digambar ulang (sesudah simpan/batal) selalu kembali ke mode baca
            sidebar.classList.remove('rkd-menyunting');

            routeButton.href = googleMapsUrl;
            if (data.linkDokumen) {
                downloadButton.href = data.linkDokumen;
                downloadButton.classList.remove('hidden');
                downloadButton.classList.add('flex');
            } else {
                downloadButton.classList.add('hidden');
                downloadButton.classList.remove('flex');
            }

            sidebar.classList.remove('translate-x-full');
            sidebar.classList.add('translate-x-0');
        }

        function closeSidebar() {
            sidebar.classList.add('translate-x-full');
            sidebar.classList.remove('translate-x-0');
        }

function adjustTableHeight() {
    const mainArea = document.querySelector('main'); 
    const header = mainArea ? mainArea.querySelector('header') : null;
    const contentScroller = mainArea ? mainArea.querySelector('div.overflow-y-auto') : null; 
    const dashboardView = document.getElementById('dashboard-view');
    const summaryBox = document.getElementById('summary-box');
    const mapCard = document.getElementById('map-card');
    const tableCard = document.getElementById('table-card');
    const tableHeader = document.getElementById('table-header');
    const tableScroller = document.getElementById('table-scroll-container');

    if (!contentScroller) return;

    if (window.innerWidth < 1280 || (dashboardView && dashboardView.classList.contains('hidden'))) {
        contentScroller.style.overflowY = 'auto'; 
        if(mapCard) mapCard.style.height = '';
        if(tableCard) tableCard.style.height = '';
        if(tableScroller) {
            tableScroller.style.maxHeight = '';
            tableScroller.style.height = '';
        }
        return; 
    }

    if (mainArea && header && summaryBox && mapCard && tableCard && tableHeader && tableScroller) {
        try {
            const mainHeight = mainArea.offsetHeight;
            const headerHeight = header.offsetHeight;
            const contentPaddingY = 48; 
            const summaryHeight = summaryBox.offsetHeight;
            const gridGap = 24; 
            const bottomBuffer = 0; 
            const availableHeight = mainHeight - headerHeight - contentPaddingY - summaryHeight - gridGap - bottomBuffer;
            const targetGridRowHeight = Math.max(availableHeight, 300);
            mapCard.style.height = targetGridRowHeight + 'px';
            tableCard.style.height = targetGridRowHeight + 'px';
            const tableHeaderHeight = tableHeader.offsetHeight;
            const scrollerMaxHeight = targetGridRowHeight - tableHeaderHeight - 2;

            tableScroller.style.maxHeight = scrollerMaxHeight + 'px';
            tableScroller.style.height = scrollerMaxHeight + 'px';
            contentScroller.style.overflowY = 'hidden';

        } catch (e) {
            console.error("Error calculating heights:", e);
            contentScroller.style.overflowY = 'auto'; 
        }
    }
}

// --- FITUR GEMINI AI: GENERATE PENGKAJIAN DAMPAK VIA GET REQUEST ---
async function generateDampakAI() {
    const btn = document.getElementById('btnAI-Dampak');
    const textarea = document.getElementById('pengkajianDampak');

    // 1. Kumpulkan konteks dari form
    const dataPayload = {
    mode: 'generateAI',
    bencana: document.getElementById('jenisBencana').value || 'bencana',
    desa: document.getElementById('alamatDesa').value || 'desa tersebut',
    kecamatan: document.getElementById('alamatKecamatan').value || 'kecamatan tersebut',
    kerugian: document.getElementById('nilaiKerugian').value || '0',
    panjang: document.getElementById('ukuranPanjang').value || '0',
    lebar: document.getElementById('ukuranLebar').value || '0',
    konstruksi: document.getElementById('jenisKonstruksi').value || 'tidak diketahui',
    anggotaKeluarga: document.getElementById('jumlahKeluarga').value || '0',  
    catatanTambahan: document.getElementById('pengkajianDampak').value.trim() || '' 
};

    // Validasi sederhana
    if (dataPayload.bencana === 'bencana' || dataPayload.kecamatan === 'kecamatan tersebut') {
        customAlert("Mohon isi minimal 'Jenis Bencana' dan 'Kecamatan' di form agar AI bisa menyusun narasi.", "warning");
        return;
    }

    // 2. Ubah UI saat loading
    btn.disabled = true;
    btn.innerHTML = '<span class="material-symbols-outlined text-[12px] animate-spin">progress_activity</span> Memproses...';
    textarea.value = "AI sedang menyusun kalimat laporan. Mohon tunggu...";

    try {
        // 3. Ubah payload menjadi format URL Parameter (contoh: ?mode=generateAI&bencana=Banjir...)
        const params = new URLSearchParams(dataPayload).toString();
        const urlAI = `${DATA_URL}?${params}`;

        // 4. Tembak ke Apps Script menggunakan metode GET (bebas error CORS)
        const response = await fetch(urlAI, {
            method: 'GET' 
        });

        const responseData = await response.json();

        // 5. Tampilkan hasilnya
        if (responseData.status === 'sukses') {
            textarea.value = responseData.text;
        } else {
            textarea.value = "Terjadi masalah: " + (responseData.message || "Gagal menyusun narasi.");
        }

    } catch (error) {
        console.error("Error panggil Apps Script:", error);
        textarea.value = "Gagal terhubung ke server E-JITUPASNA. Pastikan kamu sudah Deploy as New Version di Apps Script.";
    } finally {
        // 6. Kembalikan UI tombol ke semula
        btn.disabled = false;
        btn.innerHTML = '<span class="material-symbols-outlined text-[12px]">magic_button</span> Susun Narasi AI';
    }
}

        /* ══════════════════════════════════════════════════════════════════
           TAMPIL SEKETIKA DARI SIMPANAN
           ══════════════════════════════════════════════════════════════════
           Tarikan pertama ke Apps Script makan beberapa detik. Selama itu
           layar pembuka menahan semua orang, padahal salinan data terakhir
           (rk-data-terakhir, ditulis modul DATA TERAKHIR YANG BERHASIL) sudah
           ada di perangkat ini. Salinan itu ditampilkan dulu, ditandai
           lencana berjam, lalu fetchData() di bawah menggantinya dengan data
           segar - prosesDataLaporan mengenali urutannya dari __rkDariSimpanan.

           Data pribadi: salinan LENGKAP hanya dipakai bila sesi petugas masih
           berlaku di perangkat ini; tamu hanya dilayani salinan yang memang
           sudah disamarkan server (_samar). Tidak cocok - dilewati, layar
           pembuka menunggu server seperti biasa. */
        (function tampilkanSimpanan() {
            const BATAS_UMUR = 30 * 864e5;   /* salinan lebih tua dari 30 hari tidak dipakai */
            let teks = null, jam = 0;
            try {
                teks = localStorage.getItem("rk-data-terakhir");
                jam = Number(localStorage.getItem("rk-data-terakhir-jam")) || 0;
            } catch (e) { return; }
            if (!teks || !jam || Date.now() - jam > BATAS_UMUR) return;

            let data;
            try { data = JSON.parse(teks); } catch (e) { return; }
            /* jawaban galat {status:"gagal"} juga berstatus 200 dan bisa ikut tersimpan */
            if (!Array.isArray(data) || !data.length) return;

            const masuk = !!(window.rkSesi && rkSesi.aktif());
            const samar = data[0] && data[0]._samar === true;
            if (masuk === samar) return;

            let lencana = null, jamUlang = 0;
            function teksJam() {
                try {
                    return new Date(jam).toLocaleString("id-ID",
                        { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
                } catch (e) { return ""; }
            }
            function buang() {
                if (jamUlang) { clearInterval(jamUlang); jamUlang = 0; }
                if (lencana) { lencana.remove(); lencana = null; }
            }
            function pasangLencana() {
                lencana = document.createElement("div");
                lencana.id = "rk-lencana-simpanan";
                lencana.setAttribute("role", "status");
                lencana.style.cssText =
                    "position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:99990;" +
                    "max-width:calc(100vw - 32px);padding:6px 14px;border-radius:999px;" +
                    "background:rgba(17,24,39,.9);color:#f9fafb;font-family:inherit;font-size:12px;font-weight:600;line-height:1.4;" +
                    "box-shadow:0 4px 14px rgba(0,0,0,.25);pointer-events:none;" +
                    "white-space:nowrap;overflow:hidden;text-overflow:ellipsis";
                lencana.textContent = "Data tersimpan " + teksJam() + " · memperbarui…";
                document.body.appendChild(lencana);
            }

            window.rkSimpananInstan = {
                /* Dipanggil prosesDataLaporan pada jawaban pertama sesudah simpanan.
                   Jawaban itu bisa saja simpanan yang SAMA, dilayani modul DATA
                   TERAKHIR karena servernya gagal - itu dibedakan lewat hitungan
                   gagal beruntunnya, supaya lencana tidak hilang seolah datanya
                   sudah segar. */
                selesai: function () {
                    const gagal = window.rkPutusData ? window.rkPutusData.gagalBeruntun() : 0;
                    if (!gagal) { buang(); return; }
                    if (lencana) lencana.textContent = "Data tersimpan " + teksJam() + " · server belum terjangkau";
                    if (!jamUlang) jamUlang = setInterval(function () {
                        if (window.rkPutusData && !window.rkPutusData.gagalBeruntun()) buang();
                    }, 3000);
                }
            };

            window.__rkDariSimpanan = true;
            try {
                prosesDataLaporan(data, masuk ? rkSesi.token() : "", true);
            } catch (e) {
                console.warn("[simpanan] salinan tidak bisa ditampilkan:", e);
                window.__rkDariSimpanan = false;
                lastDataString = "";
                return;
            }
            pasangLencana();
        })();

        fetchData();
        /* Lewat window.fetchData, BUKAN rujukan langsung: penjaga irama (rkIrama)
           membungkus ulang window.fetchData SESUDAH baris ini jalan. Rujukan
           langsung menyimpan fungsi lama, dan dasbor jadi menarik seluruh data
           tiap 5 detik tanpa henti - itu yang membuat Apps Script kewalahan
           lalu menjawab 404. */
        fetchInterval = setInterval(function () { window.fetchData(); }, 5000);
	fetchWeather();
	setInterval(fetchWeather, 600000);
	window.addEventListener('resize', adjustTableHeight); 

    const themeToggle = document.getElementById('theme-toggle');
    const html = document.documentElement;

    themeToggle.addEventListener('click', () => {
        html.classList.toggle('dark');
        const isDark = html.classList.contains('dark');

        // Hanya bertukar otomatis selama pengguna belum memilih basemap
        // sendiri lewat kontrol layer.
        if (!basemapDipilihManual) {
            abaikanGantiBasemap = true;
            if (isDark) {
                if (map.hasLayer(osm)) map.removeLayer(osm);
                if (!map.hasLayer(dark)) map.addLayer(dark);
            } else {
                if (map.hasLayer(dark)) map.removeLayer(dark);
                if (!map.hasLayer(osm)) map.addLayer(osm);
            }
            abaikanGantiBasemap = false;
        }

        const newTextColor = isDark ? '#EAEAEA' : '#333';
        const newGridColor = isDark ? '#404040' : '#E5E7EB';

        Object.values(reportChartInstances).forEach(chart => {
            
            if (chart.options.plugins && chart.options.plugins.legend) {
                chart.options.plugins.legend.labels.color = newTextColor;
            }

            if (chart.options.scales) {
                ['x', 'y', 'r'].forEach(axis => {
                    if (chart.options.scales[axis]) {
                        if (chart.options.scales[axis].ticks) {
                            chart.options.scales[axis].ticks.color = newTextColor;
                            if(axis === 'r') chart.options.scales[axis].ticks.backdropColor = 'transparent';
                        }
                        if (chart.options.scales[axis].grid) {
                            chart.options.scales[axis].grid.color = newGridColor;
                        }
                    }
                });
            }

            chart.update('none'); 
        });
    });


    // ---------------------------------------------------------------------
    // TEMA MENGIKUTI PERANGKAT
    // Tombol tema tetap bisa dipakai, tapi hanya berlaku selama halaman
    // terbuka - pilihannya sengaja tidak disimpan. Muat ulang = kembali
    // mengikuti setelan perangkat.
    //
    // Di bawah ini menangani perubahan tema perangkat SELAGI web terbuka.
    // ---------------------------------------------------------------------
    if (window.matchMedia) {
        const kueriGelap = window.matchMedia('(prefers-color-scheme: dark)');

        const ikutiPerangkat = function (e) {
            // Sengaja menekan tombol yang sudah ada, bukan menulis ulang
            // logikanya - supaya basemap peta & warna grafik ikut berubah.
            // Tema yang dipatok di lembar Pengaturan tidak ikut perangkat.
            try {
                const s = JSON.parse(localStorage.getItem('rk-pengaturan') || '{}') || {};
                if (s.tema === 'terang' || s.tema === 'gelap') return;
            } catch (galat) {}
            if (e.matches !== html.classList.contains('dark')) themeToggle.click();
        };

        if (kueriGelap.addEventListener) kueriGelap.addEventListener('change', ikutiPerangkat);
        else if (kueriGelap.addListener) kueriGelap.addListener(ikutiPerangkat); // browser lama
    }

        function setInitialMapLayer() {
            if (!html.classList.contains('dark')) return;

            // Penanda dinaikkan dulu: Leaflet memicu 'baselayerchange' juga
            // saat layer ditambah lewat kode, bukan hanya saat diklik
            // pengguna. Tanpa ini, pemasangan peta gelap saat halaman dimuat
            // salah dianggap sebagai pilihan basemap manual - akibatnya
            // tombol tema berhenti mengganti peta setelahnya.
            abaikanGantiBasemap = true;
            if (map.hasLayer(osm)) map.removeLayer(osm);
            dark.addTo(map);
            abaikanGantiBasemap = false;
        }
        setInitialMapLayer(); 
        fetchData();

        const hamburgerBtn = document.getElementById('hamburger-btn');
        const filterSidebar = document.getElementById('filter-sidebar');
        const filterOverlay = document.getElementById('filter-overlay');
        const closeFilterBtn = document.getElementById('close-filter-btn');

        hamburgerBtn.addEventListener('click', () => {
            filterSidebar.classList.remove('-translate-x-full');
            filterSidebar.classList.add('translate-x-0');
            filterOverlay.classList.remove('hidden');
        });

        function closeFilterSidebar() {
            filterSidebar.classList.add('-translate-x-full');
            filterSidebar.classList.remove('translate-x-0');
            filterOverlay.classList.add('hidden');
        }

        closeFilterBtn.addEventListener('click', closeFilterSidebar);
        filterOverlay.addEventListener('click', closeFilterSidebar);

        const timeFilterButtons = document.querySelectorAll('#time-filter-buttons .filter-btn');
        timeFilterButtons.forEach(button => {
            button.addEventListener('click', () => {
                timeFilterButtons.forEach(btn => {
                    btn.classList.remove('bg-primary/10', 'text-primary', 'font-medium');
                });
                button.classList.add('bg-primary/10', 'text-primary', 'font-medium');
                currentTimeFilter = button.getAttribute('data-filter');
		currentPage = 1;
                applyFiltersAndProcess(true);
            });
        });

function switchView(viewName) {
    const dashboardView = document.getElementById('dashboard-view');
    const reportsView = document.getElementById('reports-view');
    const navPill = document.getElementById('nav-pill');
    const navDashboard = document.getElementById('nav-dashboard');
    const navReports = document.getElementById('nav-reports');
    const floatBtn = document.getElementById('open-form-btn'); 
    const weatherFocusView = document.getElementById('weather-focus-view');
    const mainArea = document.querySelector('main'); 
    const contentScroller = mainArea ? mainArea.querySelector('div.overflow-y-auto') : null;
    const textActive = ['text-primary', 'hover:text-primary', 'dark:hover:text-primary'];
    const textInactive = ['text-gray-500', 'dark:text-gray-400', 'hover:text-gray-900', 'dark:hover:text-gray-100'];
    const animVisible = ['opacity-100', 'scale-100']; 
    const animHidden = ['opacity-0', 'scale-95'];
    const btnVisible = ['opacity-100', 'scale-100'];
    const btnHidden = ['opacity-0', 'scale-0'];

    if (isWeatherMode) {
        isWeatherMode = false; 
        
        if (weatherFocusView) {
            weatherFocusView.classList.remove(...animVisible);
            weatherFocusView.classList.add(...animHidden);
            
            setTimeout(() => {
                weatherFocusView.classList.add('hidden');
                if (navPill) navPill.classList.remove('hidden');
                
                enterNewView(viewName); 
            }, 300);
        } else {
            enterNewView(viewName);
        }
        return; 
    }

    if (viewName === 'dashboard') {
        if (reportsView && !reportsView.classList.contains('hidden')) {
            reportsView.classList.remove(...animVisible);
            reportsView.classList.add(...animHidden);
            setTimeout(() => enterNewView('dashboard'), 300);
        } else {
            enterNewView('dashboard');
        }

    } else if (viewName === 'reports') {
        if (dashboardView && !dashboardView.classList.contains('hidden')) {
            dashboardView.classList.remove(...animVisible);
            dashboardView.classList.add(...animHidden);
            
            if (floatBtn) { 
                floatBtn.classList.remove(...btnVisible);
                floatBtn.classList.add(...btnHidden);
            }
            setTimeout(() => enterNewView('reports'), 300);
        } else {
            enterNewView('reports');
        }
    }

    function enterNewView(target) {
        if (navPill) navPill.classList.remove('hidden');

        if (target === 'dashboard') {
            if(reportsView) reportsView.classList.add('hidden');
            
            if(document.getElementById('summary-box')) document.getElementById('summary-box').classList.remove('hidden');
            if(document.getElementById('dashboard-grid')) document.getElementById('dashboard-grid').classList.remove('hidden');
            
            if(dashboardView) {
                dashboardView.classList.remove('hidden');
                void dashboardView.offsetWidth; 
                dashboardView.classList.remove(...animHidden);
                dashboardView.classList.add(...animVisible);
            }
            
            if (navPill) {
                navPill.classList.remove('translate-x-full');
                navPill.classList.add('translate-x-0');
            }
            navDashboard.classList.add(...textActive);
            navDashboard.classList.remove(...textInactive);
            navReports.classList.remove(...textActive);
            navReports.classList.add(...textInactive);

            if(floatBtn) {
                floatBtn.classList.remove('hidden'); 
                void floatBtn.offsetWidth; 
                floatBtn.classList.remove(...btnHidden); 
                floatBtn.classList.add(...btnVisible);   
            }
            
            if (typeof adjustTableHeight === 'function') adjustTableHeight();
            if (map) map.invalidateSize(); 

        } else {
            if(dashboardView) dashboardView.classList.add('hidden');
            if(document.getElementById('summary-box')) document.getElementById('summary-box').classList.add('hidden');
            if(document.getElementById('dashboard-grid')) document.getElementById('dashboard-grid').classList.add('hidden');
            if(floatBtn) floatBtn.classList.add('hidden');
            
            if(reportsView) {
                reportsView.classList.remove('hidden');
                
                if(contentScroller) {
                    contentScroller.style.overflowY = 'auto';
                    contentScroller.style.height = ''; 
                    contentScroller.style.maxHeight = ''; 
                }

                void reportsView.offsetWidth;
                reportsView.classList.remove(...animHidden);
                reportsView.classList.add(...animVisible);
                
                requestAnimationFrame(() => {
                    setTimeout(() => {
                        renderReportCharts(getFilteredData(true), true); 
                    }, 50); 
                });
            }

            if (navPill) {
                navPill.classList.remove('translate-x-0');
                navPill.classList.add('translate-x-full');
            }
            navDashboard.classList.remove(...textActive);
            navDashboard.classList.add(...textInactive);
            navReports.classList.add(...textActive);
            navReports.classList.remove(...textInactive);
        }
    }
}
    
    let reportChartInstances = {};

    function renderReportCharts(data, enableAnimation = false) {
        const sourceData = data || allData;
        if (!sourceData) return
        let materialStats = {};
        let trendDataMap = {}; 
        let kerusakanMap = { "Rusak Ringan": 0, "Rusak Sedang": 0, "Rusak Berat": 0 };
        let konstruksiMap = {};
        let kecamatanMap = {};        // { kecamatan: { total, jenis: {} } }
        let bagianMap = {};           // { "Atap": 12, ... }
        let jenisBencanaSet = new Set();
        let jiwaMap = {};             // { "Banjir": 48, ... }
        let jiwaLaporanTerisi = 0;    // berapa laporan yang mengisi jumlah jiwa
        // Status penanganan, aturannya disalin persis dari updateSummaryStats()
        let statusMap = { "Menunggu Penyaluran": 0, "Menunggu Monitoring": 0, "Tuntas": 0 };
        const startDateVal = document.getElementById('filter-start-date').value;
        const endDateVal = document.getElementById('filter-end-date').value;
        let isDaily = false;

        if (startDateVal && endDateVal) {
            const start = new Date(startDateVal);
            const end = new Date(endDateVal);
            const diffTime = Math.abs(end - start);
            const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)); 
            if (diffDays <= 32) { 
                isDaily = true;
            }
        }

        const titleEl = document.getElementById('tren-chart-title');
        if(titleEl) {
            titleEl.innerText = isDaily ? "Tren Kejadian Bencana (Harian)" : "Tren Kejadian Bencana (Bulanan)";
        }

        sourceData.forEach(d => {
            const jenisBencana = (String(d.bencana || '').trim()) || 'Lainnya';
            jenisBencanaSet.add(jenisBencana);

            // --- Beban per kecamatan, dirinci menurut jenis bencananya ---
            const namaKec = (String(d.kec || '').trim()) || 'Tidak Diketahui';
            if (!kecamatanMap[namaKec]) kecamatanMap[namaKec] = { total: 0, jenis: {} };
            kecamatanMap[namaKec].total++;
            kecamatanMap[namaKec].jenis[jenisBencana] = (kecamatanMap[namaKec].jenis[jenisBencana] || 0) + 1;

            // --- Jiwa terdampak. Tidak semua laporan mengisi kolom ini,
            //     jadi yang terisi ikut dihitung untuk ditulis apa adanya. ---
            const jiwa = parseFloat(d.jumlahKeluarga);
            if (!isNaN(jiwa) && jiwa > 0) {
                jiwaMap[jenisBencana] = (jiwaMap[jenisBencana] || 0) + jiwa;
                jiwaLaporanTerisi++;
            }

            // --- Anatomi kerusakan. Satu laporan bisa menyebut beberapa
            //     bagian sekaligus ("Atap, Dinding"), jadi dipecah dulu. ---
            String(d.bagianRusak || '').split(',').forEach(function (bagian) {
                const b = bagian.trim();
                if (b && b !== '-') bagianMap[b] = (bagianMap[b] || 0) + 1;
            });

            if(d.bantuan && typeof d.bantuan === 'object') {
                for (const [mat, jumlah] of Object.entries(d.bantuan)) {
                    const val = parseFloat(jumlah);
                    if(val > 0) materialStats[mat] = (materialStats[mat] || 0) + val;
                }
            }
            if(d.dateObj && d.dateObj instanceof Date && !isNaN(d.dateObj)) {
                let sortKey, labelName;
                if (isDaily) {
                    const y = d.dateObj.getFullYear();
                    const m = String(d.dateObj.getMonth() + 1).padStart(2, '0');
                    const day = String(d.dateObj.getDate()).padStart(2, '0');
                    sortKey = `${y}-${m}-${day}`;
                    labelName = d.dateObj.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
                } else {
                    const y = d.dateObj.getFullYear();
                    const m = String(d.dateObj.getMonth() + 1).padStart(2, '0');
                    sortKey = `${y}-${m}`;
                    labelName = d.dateObj.toLocaleDateString('id-ID', { month: 'short', year: 'numeric' });
                }

                if(!trendDataMap[sortKey]) trendDataMap[sortKey] = { label: labelName, count: 0, jenis: {} };
                trendDataMap[sortKey].count++;
                trendDataMap[sortKey].jenis[jenisBencana] = (trendDataMap[sortKey].jenis[jenisBencana] || 0) + 1;
            }
            // --- Status penanganan. Tiga cabangnya saling meniadakan dan
            //     menutup semua kemungkinan, jadi jumlah ketiganya selalu
            //     sama dengan jumlah laporan. ---
            const sudahDibantu = checkIsDibantu(d);
            const terpalSaja = checkIsOnlyTerpal(d);
            if ((sudahDibantu && d.linkMonitoring) || !sudahDibantu || terpalSaja) {
                statusMap["Tuntas"]++;
            } else if (d.linkSerahTerima) {
                statusMap["Menunggu Monitoring"]++;
            } else {
                statusMap["Menunggu Penyaluran"]++;
            }

            let level = d.kerusakan || "Tanpa Kategori";
            if (level.toLowerCase().includes("ringan")) level = "Rusak Ringan";
            else if (level.toLowerCase().includes("sedang")) level = "Rusak Sedang";
            else if (level.toLowerCase().includes("berat")) level = "Rusak Berat";
            kerusakanMap[level] = (kerusakanMap[level] || 0) + 1;

            let kons = d.konstruksi || "Lainnya";
            if (!konstruksiMap[kons]) konstruksiMap[kons] = { "Rusak Ringan": 0, "Rusak Sedang": 0, "Rusak Berat": 0, "Lainnya": 0 };
            if (["Rusak Ringan", "Rusak Sedang", "Rusak Berat"].includes(level)) konstruksiMap[kons][level]++;
            else konstruksiMap[kons]["Lainnya"]++;
        });

        // Penggambarannya diserahkan ke rkLukisReports() (modul LEMBAR REPORTS
        // di ekor berkas). Di sini cukup menghitung; hasil hitungan disimpan
        // supaya bisa digambar ulang begitu modulnya siap atau tema berganti.
        window.__rkReportsData = {
            total: sourceData.length,
            isDaily: isDaily,
            tren: Object.keys(trendDataMap).sort().map(k => trendDataMap[k]),
            jenisUrut: Array.from(jenisBencanaSet).sort(),
            kerusakanMap: kerusakanMap,
            konstruksiMap: konstruksiMap,
            kecamatanMap: kecamatanMap,
            bagianMap: bagianMap,
            jiwaMap: jiwaMap,
            jiwaLaporanTerisi: jiwaLaporanTerisi,
            statusMap: statusMap,
            materialStats: materialStats
        };
        if (typeof window.rkLukisReports === 'function') {
            try { window.rkLukisReports(window.__rkReportsData); }
            catch (e) { console.error('[reports] gagal menggambar:', e); }
        }
    }

function toggleFormView() {
    const dashboard = document.getElementById('dashboard-view');
    const reports = document.getElementById('reports-view');
    const formView = document.getElementById('form-view');
    const btn = document.getElementById('open-form-btn');
    const icon = btn ? btn.querySelector('.material-symbols-outlined') : null;
    const mainScroller = document.getElementById('main-scroller');

    // Kelas animasi standar (sama seperti fitur switchView)
    const animVisible = ['opacity-100', 'scale-100'];
    const animHidden = ['opacity-0', 'scale-95'];

    if (formView.classList.contains('hidden')) {
        // == BUKA FORM ==
        
        // 1. Cari view mana yang sedang terbuka (Dashboard atau Reports)
        let activeView = !dashboard.classList.contains('hidden') ? dashboard : (!reports.classList.contains('hidden') ? reports : null);

        // 2. Mainkan animasi memudar/keluar untuk view yang aktif
        if (activeView) {
            activeView.classList.remove(...animVisible);
            activeView.classList.add(...animHidden);
        }

        // Animasi Tombol "+" memutar menjadi "x"
        if(btn) {
            btn.classList.replace('bg-primary', 'bg-red-600');
            btn.classList.replace('shadow-blue-500/50', 'shadow-red-600/50');
            btn.title = "Tutup Formulir";
        }
        if (icon) icon.style.transform = 'rotate(135deg)';

        // 3. Tunggu 300ms sampai animasi view lama selesai, baru munculkan form
        setTimeout(() => {
            if (activeView) activeView.classList.add('hidden'); // Hilangkan dari layout
            
            formView.classList.remove('hidden'); // Munculkan form di layout
            if(mainScroller) { mainScroller.style.overflowY = 'auto'; mainScroller.scrollTop = 0; }
            
            void formView.offsetWidth; // Pancing browser untuk me-render ulang (reflow)
            
            // Mainkan animasi masuk untuk form
            formView.classList.remove(...animHidden);
            formView.classList.add(...animVisible);
        }, 300);

    } else {
        // == TUTUP FORM ==
        
        // 1. Mainkan animasi memudar/keluar untuk form
        formView.classList.remove(...animVisible);
        formView.classList.add(...animHidden);

        // Animasi Tombol "x" berputar kembali ke "+"
        if(btn) {
            btn.classList.replace('bg-red-600', 'bg-primary');
            btn.classList.replace('shadow-red-600/50', 'shadow-blue-500/50');
            btn.title = "Buat Laporan Baru";
        }
        if (icon) icon.style.transform = 'rotate(0deg)';

        // 2. Tunggu 300ms, lalu kembalikan view yang sebelumnya dibuka
        setTimeout(() => {
            formView.classList.add('hidden'); // Hilangkan form dari layout
            
            // Cek variabel lastActiveView untuk mengembalikan view yang tepat
            let viewToRestore = (typeof lastActiveView !== 'undefined' && lastActiveView === 'reports') ? reports : dashboard;
            
            viewToRestore.classList.remove('hidden'); // Munculkan di layout
            if(mainScroller) mainScroller.scrollTop = 0;
            
            void viewToRestore.offsetWidth; // Pancing reflow
            
            // Mainkan animasi masuk untuk dashboard/reports
            viewToRestore.classList.remove(...animHidden);
            viewToRestore.classList.add(...animVisible);
            
            // Update ukuran Peta dan Tabel agar tidak error setelah disembunyikan
            if(typeof map !== 'undefined') map.invalidateSize(); 
            if(typeof adjustTableHeight === 'function') adjustTableHeight();
        }, 300);
    }
}

        // Setup List Builder (Untuk Personil, Unsur, Kerusakan)
        function setupListBuilder(prefix) {
            const selectEl = document.getElementById(prefix + 'Select');
            const inputLain = document.getElementById(prefix + 'LainnyaInput');
            const btnAdd = document.getElementById(prefix + 'Button');
            const container = document.getElementById(prefix + 'ListContainer');
            
            if(!selectEl || !btnAdd || !container) return; 

            // Listener Select
            selectEl.addEventListener('change', () => {
                if(inputLain) inputLain.style.display = (selectEl.value === 'Lainnya') ? 'block' : 'none';
            });

            // Listener Button Add
            btnAdd.addEventListener('click', (e) => {
                e.preventDefault(); // Cegah submit form
                let val = String((selectEl.value === 'Lainnya') ? inputLain.value : selectEl.value).replace(/^[\s,;]+|[\s,;]+$/g, '');
                if(!val) return customAlert("Pilih atau isi data dulu!", "warning");
                
                // Cek duplikat
                let exists = Array.from(container.querySelectorAll('li')).some(li => li.dataset.value === val);
                if(exists) return customAlert("Item sudah ditambahkan!", "info");

                const li = document.createElement('li');
                li.dataset.value = val;
                li.innerHTML = `<span class="truncate">${val}</span> <span class="remove-item material-symbols-outlined" onclick="this.parentElement.remove(); updateHiddenInputs('${prefix}')">close</span>`;
                container.appendChild(li);
                
                updateHiddenInputs(prefix);
                
                // Reset input
                selectEl.value = "";
                if(inputLain) { inputLain.value = ""; inputLain.style.display = "none"; }
                
                // Khusus Bagian Kerusakan: Tampilkan pertanyaan detail
                if(prefix === 'bagianKerusakan') toggleKerusakanDetail(val, true);
            });
        }

        function updateHiddenInputs(prefix) {
            const container = document.getElementById(`${prefix}ListContainer`);
            if(!container) return;
            
            const items = Array.from(container.querySelectorAll('li')).map(li => li.dataset.value);
            
            // Mapping ke ID hidden input yang sesuai
            let targetId = '';
            if(prefix === 'personil') targetId = 'personilyangBerangkat';
            else if (prefix === 'unsur') targetId = 'unsuryangTerlibat';
            else if (prefix === 'bagianKerusakan') targetId = 'bagianKerusakan';
            
            const targetEl = document.getElementById(targetId);
            if(targetEl) targetEl.value = (prefix === 'personil' || prefix === 'unsur') ? rapikanDaftarNama(items.join(', ')) : items.join(', ');

            // Khusus kerusakan, jika item dihapus, sembunyikan detailnya
            if (prefix === 'bagianKerusakan') {
                document.querySelectorAll('.kerusakan-fisik-group').forEach(el => el.style.display = 'none');
                items.forEach(val => toggleKerusakanDetail(val, true));
            }
        }

        function toggleKerusakanDetail(bagian, show) {
            // Cari elemen yang punya data-category sama dengan bagian kerusakan
            const groups = document.querySelectorAll(`.kerusakan-fisik-group[data-category="${bagian}"]`);
            groups.forEach(g => g.style.display = show ? 'block' : 'none');
        }

        // Panggil fungsi setup saat halaman dimuat
        document.addEventListener('DOMContentLoaded', () => {
            setupListBuilder('personil');
            setupListBuilder('unsur');
            setupListBuilder('bagianKerusakan');
	
	// DROPDOWN KECAMATAN / DESA
        window.dataJember = {
            "Ajung": ["Ajung","Klompangan","Mangaran","Pancakarya","Rowoindah","Sukamakmur","Wirowongso"],
            "Ambulu": ["Ambulu","Andongsari","Karang Anyar","Pontang","Sabrang","Sumberejo","Tegalsari"],
            "Arjasa": ["Arjasa","Biting","Candijati","Darsono","Kamal","Kemuning Lor"],
            "Bangsalsari": ["Badean","Bangsalsari","Banjarsari","Curahkalong","Gambirono","Karangsono","Langkap","Petung","Sukorejo","Tisnogambar","Tugusari"],
            "Balung": ["Balung Kidul","Balung Kulon","Balung Lor","Curahlele","Gumelar","Karangduren","Karang Semanding","Tutul"],
            "Gumukmas": ["Bagorejo","Gumukmas","Karangrejo","Kepanjen","Mayangan","Menampu","Purwoasri","Tembokrejo"],
            "Jelbuk": ["Jelbuk","Panduman","Sucopangepok","Sugerkidul","Sukojember","Sukowiryo"],
            "Jenggawah": ["Jatisari","Jenggawah","Kemuningsari Kidul","Cangkring","Jatimulyo","Kertonegoro","Sruni","Wonojati"],
            "Jombang": ["Jombang","Keting","Ngampelrejo","Padomasan","Sarimulyo","Wringinagung"],
            "Kalisat": ["Ajung","Gambiran","Glagahwero","Gumuksari","Kalisat","Patempuran","Plalangan","Sebanen","Sukoreno","Sumberjeruk","Sumberkalong","Sumberketempa"],
            "Kaliwates": ["Jember Kidul","Kaliwates","Kebon Agung","Kepatihan","Mangli","Sempusari","Tegal Besar"],
            "Kencong": ["Cakru","Kencong","Kraton","Paseban","Wonorejo"],
            "Ledokombo": ["Karangpaiton","Ledokombo","Lembengan","Slateng","Sukogidri","Sumberanget","Sumberbulus","Sumberlesung","Sumbersalak","Suren"],
            "Mayang": ["Mayang","Mrawan","Seputih","Sidomukti","Sumberkejayan","Tegalwaru","Tegalrejo"],
            "Mumbulsari": ["Karang Kedawung","Kawangrejo","Lampeji","Lengkong","Mumbulsari","Suco","Tamansari"],
            "Panti": ["Glagahwero","Kemiri","Kemuningsari Lor","Pakis","Panti","Serut","Suci"],
            "Pakusari": ["Bedadung","Jatian","Kertosari","Pakusari","Patemon","Subo","Sumberpinang"],
            "Patrang": ["Banjarsengon","Baratan","Bintoro","Gebang","Jemberlor","Jumerto","Patrang","Slawu"],
            "Puger": ["Bagon","Grenden","Jambearum","Kasiyan","Kasiyan Timur","Mlokorejo","Mojomulyo","Mojosari","Puger Kulon","Puger Wetan","Wonosari","Wringintelu"],
            "Rambipuji": ["Curahmalang","Gugut","Kaliwining","Nogosari","Pecoro","Rambigundam","Rambipuji","Rowotamtu"],
            "Semboro": ["Pondokdalem","Pondokjoyo","Rejoagung","Semboro","Sidomekar","Sidomulyo"],
            "Silo": ["Garahan","Harjomulyo","Karangharjo","Mulyorejo","Pace","Sempolan","Sidomulyo","Silo","Sumberjati"],
            "Sukorambi": ["Dukuhmencek","Jubung","Karangpring","Klungkung","Sukorambi"],
            "Sukowono": ["Arjasa","Balet Baru","Dawuhanmangli","Mojogemi","Pocangan","Sukokerto","Sukorejo","Sukosari","Sukowono","Sumberwringin","Sumberdanti","Sumberwaru"],
            "Sumberbaru": ["Gelang","Jambesari","Jamintoro","Jatiroto","Kaliglagah","Karangbayat","Pringgowirawan","Rowotengah","Sumberagung","Yosorati"],
            "Sumberjambe": ["Cumedak","Gunungmalang","Jambearum","Plerean","Pringgondani","Randuagung","Rowosari","Sumberjambe","Sumberpakem"],
            "Sumbersari": ["Antirogo","Karangrejo","Kebonsari","Kranjingan","Sumbersari","Tegalgede","Wirolegi"],
            "Tanggul": ["Darungan","Klatakan","Kramat Sukoharjo","Manggisan","Patemon","Selodakon","Tanggul Kulon","Tanggul Wetan"],
            "Tempurejo": ["Andongrejo","Curahnongko","Curahtakir","Pondokrejo","Sidodadi","Sanenrejo","Tempurejo","Wonoasri"],
            "Umbulsari": ["Gadingrejo","Gunungsari","Mundurejo","Paleran","Sidorejo","Sukoreno","Tanjungsari","Tegalwangi","Umbulrejo","Umbulsari"],
            "Wuluhan": ["Ampel","Dukuhdempok","Glundengan","Kesilir","Lojejer","Tamansari","Tanjungrejo"]
        };
        const kecamatanSelect = document.getElementById('alamatKecamatan');
        const desaSelect = document.getElementById('alamatDesa');
        if (kecamatanSelect) {
            Object.keys(window.dataJember).sort().forEach(kec => kecamatanSelect.add(new Option(kec, kec)));
            kecamatanSelect.addEventListener('change', () => {
                const sel = kecamatanSelect.value;
                desaSelect.innerHTML = '';
                if (sel) {
                    desaSelect.disabled = false;
                    desaSelect.add(new Option('Pilih Kelurahan/Desa...', ''));
                    window.dataJember[sel].sort().forEach(d => desaSelect.add(new Option(d, d)));
                } else {
                    desaSelect.disabled = true;
                    desaSelect.add(new Option('Pilih Kecamatan Dulu...', ''));
                }
            });
        }

        // DROPDOWN SEKTOR / SUB SEKTOR
        const dataSektor = {
            "Perumahan dan Permukiman": ["Perumahan","Prasarana Lingkungan Perumahan","Prasarana Sosial Masyarakat"],
            "Infrastruktur Pembangunan": ["Transportasi Darat, Laut, dan Udara","Energi","Pos dan Telekomunikasi","Air dan Sanitasi","Pemerintahan Umum"],
            "Ekonomi": ["Pertanian dan Peternakan","Perkebunan","Perikanan","Industri Kecil dan Menengah","Perdagangan","Pariwisata","Perbankan"],
            "Sosial dan Kemanusiaan": ["Kesehatan","Pendidikan","Agama","Budaya","Perlindungan Sosial","Kependudukan","Ketahanan Pangan","Keamanan dan Ketertiban"],
            "Lintas Sektor": ["Tata Kelola Pemerintahan","Lingkungan Hidup","Gender"]
        };
        const sektorSelect = document.getElementById('sektor');
        const subSektorSelect = document.getElementById('subSektor');
        if (sektorSelect) {
            sektorSelect.addEventListener('change', () => {
                const sel = sektorSelect.value;
                subSektorSelect.innerHTML = '';
                if (sel && dataSektor[sel]) {
                    subSektorSelect.disabled = false;
                    subSektorSelect.add(new Option('Pilih Sub Sektor...', ''));
                    dataSektor[sel].forEach(s => subSektorSelect.add(new Option(s, s)));
                } else {
                    subSektorSelect.disabled = true;
                    subSektorSelect.add(new Option('Pilih Sektor Dulu...', ''));
                }
            });
        }

	// TOGGLE WAKTU
        const toggleWaktu = document.getElementById('toggleWaktu');
        const containerManualWaktu = document.getElementById('containerManualWaktu');
        const labelWaktu = document.getElementById('labelWaktu');
        const descWaktu = document.getElementById('descWaktu');
        const inputWaktuManual = document.getElementById('inputWaktuManual');

        if (toggleWaktu) {
            toggleWaktu.addEventListener('change', function() {
                if (this.checked) {
                    containerManualWaktu.classList.remove('hidden');
                    labelWaktu.textContent = "Asesmen Masa Lampau";
                    descWaktu.textContent = "Silakan atur tanggal dan jam asesmen.";
                    labelWaktu.classList.add('text-primary');
                    if (!inputWaktuManual.value) {
                        const now = new Date();
                        now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
                        inputWaktuManual.value = now.toISOString().slice(0, 16);
                    }
                } else {
                    containerManualWaktu.classList.add('hidden');
                    labelWaktu.textContent = "Asesmen Saat Ini";
                    descWaktu.textContent = "Waktu akan tercatat otomatis saat kirim.";
                    labelWaktu.classList.remove('text-primary');
                    inputWaktuManual.value = '';
                }
            });
        }

	// SUBMIT FORM
        const form = document.getElementById('assessmentForm');
        const submitButton = document.getElementById('submitButton');

        form.addEventListener('submit', async function(e) {
            e.preventDefault();
            const namaKK = document.getElementById('namaKK').value;
            const alamatDesa = document.getElementById('alamatDesa').value;
            if (!namaKK && !alamatDesa) {
                const lanjut = await customConfirm('Nama KK dan Desa masih kosong. Yakin ingin mengirim?', 'Data Tidak Lengkap');
if (!lanjut) return;
            }
            // Laporan untuk KK dan desa yang sama sudah tercatat? Membetulkan
            // laporan lewat formulir ini membuat baris ganda di spreadsheet -
            // yang benar lewat tombol Edit di panel laporannya.
            const kembar = cariLaporanKembar(namaKK, alamatDesa);
            if (kembar) {
                const tetapKirim = await showCustomPopup({
                    title: 'Laporan sudah ada',
                    message: `Laporan atas nama ${kembar.nama} di ${kembar.desakelurahan} sudah tercatat (${kembar.tanggalWaktu || '-'}). ` +
                             `Kalau ingin membetulkan laporan itu, tekan Batal lalu buka laporannya dan tekan Edit. ` +
                             `Kirim di sini hanya kalau ini memang kejadian yang berbeda.`,
                    type: 'confirm', confirmText: 'Kirim sebagai laporan baru', cancelText: 'Batal', cancelable: true
                });
                if (!tetapKirim) return;
            }
            submitButton.disabled = true;
            submitButton.innerHTML = '<span class="material-symbols-outlined animate-spin text-base">progress_activity</span> Mengirim...';

            try {
                const formData = await createFormDataObject();
                if (formData.filesDokumentasi.length > 8) throw new Error("Maksimal 8 foto kerusakan.");
                if (formData.filesIdentitas.length > 4) throw new Error("Maksimal 4 foto KTP/KK.");
                if (formData.filesKegiatan.length > 4) throw new Error("Maksimal 4 foto kegiatan.");

                // Kirim langsung bila ada sinyal. Bila tidak, laporan masuk
                // antrean IndexedDB dan dikirim otomatis saat sinyal kembali.
                const hasilKirim = await OFFLINE.kirimAtauAntre(formData);

                // Reset form
                form.reset();
                ['personilListContainer','unsurListContainer','bagianKerusakanListContainer'].forEach(id => { const el = document.getElementById(id); if(el) el.innerHTML = ''; });
                if(document.getElementById('locationStatus')) document.getElementById('locationStatus').innerHTML = '';
                updateHiddenInputs('personil'); updateHiddenInputs('unsur'); updateHiddenInputs('bagianKerusakan');
                document.querySelectorAll('.kerusakan-fisik-group').forEach(q => q.style.display = 'none');
                const desaSelect = document.getElementById('alamatDesa');
                if(desaSelect) { desaSelect.innerHTML = '<option value="">Pilih Kecamatan Dulu...</option>'; desaSelect.disabled = true; }
                const subSektorSelect = document.getElementById('subSektor');
                if(subSektorSelect) { subSektorSelect.innerHTML = '<option value="">Pilih Sektor Dulu...</option>'; subSektorSelect.disabled = true; }

                // Tutup form & refresh data
                toggleFormView();
                if (hasilKirim.terkirim) {
                    showNotification('✅ Laporan berhasil dikirim!');
                    if(fetchInterval) clearInterval(fetchInterval);
                    fetchData();
                    fetchInterval = setInterval(function () { window.fetchData(); }, 5000);
                } else {
                    // Jangan bilang "terkirim" kalau memang belum sampai server
                    showNotification('📥 Tanpa sinyal — laporan disimpan, akan terkirim otomatis.');
                }

            } catch (error) {
                showNotification('Gagal: ' + error.message);
            } finally {
                submitButton.disabled = false;
                submitButton.innerHTML = 'Kirim Laporan';
            }
        });

        // Cari laporan yang sudah ada untuk Nama KK + Desa yang sama. Memakai
        // data asli (bukan salinan samaran tamu); ikut jalan saat offline
        // karena data terakhir tetap ada di memori.
        function cariLaporanKembar(nama, desa) {
            const rata = v => String(v == null ? '' : v).toLowerCase().replace(/\s+/g, ' ').trim();
            const n = rata(nama), d = rata(desa);
            if (!n || n === '-' || !d) return null;
            const sumber = window.rkDataAsli || (typeof allData !== 'undefined' ? allData : []) || [];
            return sumber.find(x => rata(x.nama) === n && rata(x.desakelurahan) === d) || null;
        }

        async function createFormDataObject() {
            const formData = {};
            formData.mode = "baru";
            formData.bencana = document.getElementById('bencana').value;
            formData.jenisBencana = document.getElementById('jenisBencana').value;
            formData.sektor = document.getElementById('sektor').value;
            formData.subSektor = document.getElementById('subSektor').value;
            formData.namaKK = document.getElementById('namaKK').value;
            formData.jumlahKeluarga = document.getElementById('jumlahKeluarga').value;
            formData.statusRumah = document.getElementById('statusRumah').value;
            formData.tempatTinggalSementara = document.getElementById('tempatTinggalSementara').value;
            formData.jalanDusun = document.getElementById('jalanDusun').value;
            formData.rt = document.getElementById('rt').value;
            formData.rw = document.getElementById('rw').value;
            formData.alamatDesa = document.getElementById('alamatDesa').value;
            formData.alamatKecamatan = document.getElementById('alamatKecamatan').value;
            formData.latitude = document.getElementById('latitude').value;
            formData.longitude = document.getElementById('longitude').value;
            const isManualMode = document.getElementById('toggleWaktu').checked;
            if (isManualMode) {
                const rawDate = document.getElementById('inputWaktuManual').value;
                formData.manualTimestamp = rawDate ? new Date(rawDate).toISOString() : new Date().toISOString();
            } else {
                formData.manualTimestamp = new Date().toISOString();
            }
            formData.nomoryangBisaDihubungi = document.getElementById('nomoryangBisaDihubungi').value;
            formData.ukuranPanjang = document.getElementById('ukuranPanjang').value;
            formData.ukuranLebar = document.getElementById('ukuranLebar').value;
            formData.jenisKonstruksi = document.getElementById('jenisKonstruksi').value;
            formData.kerusakanPondasi = document.getElementById('kerusakanPondasi').value;
            formData.kerusakanRangkaStruktur = document.getElementById('kerusakanRangkaStruktur').value;
            formData.kerusakanRangkaAtap = document.getElementById('kerusakanRangkaAtap').value;
            formData.kerusakanPenutupAtap = document.getElementById('kerusakanPenutupAtap').value;
            formData.kerusakanLangit = document.getElementById('kerusakanLangit').value;
            formData.kerusakanDinding = document.getElementById('kerusakanDinding').value;
            formData.kerusakanLantai = document.getElementById('kerusakanLantai').value;
            formData.nilaiKerugian = document.getElementById('nilaiKerugian').value;
            formData.pengkajianDampak = document.getElementById('pengkajianDampak').value;
            // Seluruh material bantuan dikirim sebagai satu objek. GAS yang
            // memecahnya jadi baris-baris di sheet "Bantuan_Laporan".
            formData.bantuan = kumpulkanSemuaBantuan();
            formData.satuanBantuan = satuanBantuan();
            formData.bagianKerusakan = document.getElementById('bagianKerusakan').value;
            formData.personilyangBerangkat = document.getElementById('personilyangBerangkat').value;
            formData.personilLainnya = document.getElementById('personilLainnya').value;
            formData.unsuryangTerlibat = document.getElementById('unsuryangTerlibat').value;
            formData.unsurLainnya = document.getElementById('unsurLainnya').value;

	    // =====================================================================
// TAMBAHAN: KALKULASI NILAI KERUSAKAN & TINGKAT KERUSAKAN
// =====================================================================
// Rumus kerusakan ada di satu tempat (rkHitungKerusakan) - dipakai formulir ini
// dan kalkulator di panel Edit, jadi hasil keduanya tidak mungkin berbeda.
// Persen tiap komponen diambil dari teks pilihan, mis. "Tulangan tertekuk (15%)".
// Tingkat: 1-29% ringan, 30-70% sedang, >70% berat.
// Nilai: panjang x lebar x persen x harga per m2 menurut jenis konstruksi.
const hasilKerusakan = window.rkHitungKerusakan({
    panjang: formData.ukuranPanjang, lebar: formData.ukuranLebar, konstruksi: formData.jenisKonstruksi,
    komponen: [formData.kerusakanPondasi, formData.kerusakanRangkaStruktur, formData.kerusakanRangkaAtap,
        formData.kerusakanPenutupAtap, formData.kerusakanLangit, formData.kerusakanDinding, formData.kerusakanLantai]
});
formData.tingkatKerusakan = hasilKerusakan.tingkat;
formData.nilaiKerusakan = hasilKerusakan.nilai;
// =====================================================================

            const disposisiFile = document.getElementById('fileDisposisi').files[0];
            if (disposisiFile) {
                formData.fileDisposisi = disposisiFile.type.startsWith('image/') ? await compressImage(disposisiFile, 1024, 0.7) : await readFileRaw(disposisiFile);
            } else { formData.fileDisposisi = null; }

            const dokumentasiFiles = document.getElementById('filesDokumentasi').files;
            formData.filesDokumentasi = [];
            if (dokumentasiFiles.length > 0) {
                formData.filesDokumentasi = await Promise.all(Array.from(dokumentasiFiles).map(file =>
                    file.type.startsWith('image/') ? compressImage(file, 1024, 0.6) : readFileRaw(file)
                ));
            }
            // Foto KTP/KK & kegiatan dikirim terpisah (kolom Link Foto Identitas / Link Foto Kegiatan)
            const ambilFotoTerpisah = async (id) => {
                const el = document.getElementById(id);
                const daftar = el && el.files ? Array.from(el.files) : [];
                return Promise.all(daftar.map(file => file.type.startsWith('image/') ? compressImage(file, 1024, 0.6) : readFileRaw(file)));
            };
            formData.filesIdentitas = await ambilFotoTerpisah('filesIdentitas');
            formData.filesKegiatan = await ambilFotoTerpisah('filesKegiatan');
            return formData;
        }

        function compressImage(file, maxWidth, quality) {
            return new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.readAsDataURL(file);
                reader.onload = (event) => {
                    const img = new Image();
                    img.src = event.target.result;
                    img.onload = () => {
                        let width = img.width, height = img.height;
                        if (width > height) { if (width > maxWidth) { height *= maxWidth / width; width = maxWidth; } }
                        else { if (height > maxWidth) { width *= maxWidth / height; height = maxWidth; } }
                        const canvas = document.createElement('canvas');
                        canvas.width = width; canvas.height = height;
                        canvas.getContext('2d').drawImage(img, 0, 0, width, height);
                        const base64Data = canvas.toDataURL('image/jpeg', quality).split(',')[1];
                        resolve({ fileName: file.name, fileType: 'image/jpeg', fileData: base64Data });
                    };
                    img.onerror = reject;
                };
                reader.onerror = reject;
            });
        }

        function readFileRaw(file) {
            return new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve({ fileName: file.name, fileType: file.type, fileData: reader.result.split(',')[1] });
                reader.onerror = reject;
                reader.readAsDataURL(file);
            });
        }

	        const getLocationBtn = document.getElementById('getLocationBtn');
        const locationStatus = document.getElementById('locationStatus');
        if (getLocationBtn) {
            getLocationBtn.addEventListener('click', function() {
                if (navigator.geolocation) {
                    getLocationBtn.disabled = true;
                    locationStatus.innerHTML = '<span class="text-primary">Mencari lokasi akurat... Harap tunggu.</span>';
                    navigator.geolocation.getCurrentPosition(function(position) {
                        document.getElementById('latitude').value = position.coords.latitude.toFixed(7);
			document.getElementById('longitude').value = position.coords.longitude.toFixed(7);
                        locationStatus.innerHTML = '<b class="text-green-600">✅ Lokasi berhasil terdeteksi!</b>';
                        getLocationBtn.disabled = false;
                    }, function(error) {
                        let msg = "Gagal mendapatkan lokasi.";
                        if (error.code == error.PERMISSION_DENIED) msg = "Anda menolak izin akses lokasi. Silakan izinkan di pengaturan browser.";
                        else if (error.code == error.POSITION_UNAVAILABLE) msg = "Informasi lokasi tidak tersedia dari perangkat Anda.";
                        else if (error.code == error.TIMEOUT) msg = "Waktu permintaan habis. Coba lagi di tempat dengan sinyal lebih baik.";
                        locationStatus.innerHTML = `<b class="text-red-500">${msg}</b>`;
                        getLocationBtn.disabled = false;
                    }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
                } else {
                    locationStatus.innerHTML = '<b class="text-red-500">Geolocation tidak didukung browser ini.</b>';
                }
            });
        }
        });
   
	// --- SKRIP FITUR: AUTO-LIFT FAB BUTTON ---
    
    document.addEventListener("DOMContentLoaded", function() {
        const mainScroller = document.getElementById('main-scroller'); // Area scroll utama
        const fabBtn = document.getElementById('open-form-btn'); // Tombol Merah/Biru
        const submitBtn = document.getElementById('submitButton'); // Tombol Kirim

        if (mainScroller && fabBtn && submitBtn) {
            mainScroller.addEventListener('scroll', function() {
                // Hanya jalankan logika jika form sedang terbuka (tombol jadi merah/Close)
                // Kita cek apakah iconnya sudah berubah rotasi (tanda form aktif) atau cek ID form-view
                const isFormOpen = !document.getElementById('form-view').classList.contains('hidden');
                
                if (!isFormOpen) {
                    fabBtn.style.bottom = ''; // Reset jika form tertutup
                    return; 
                }

                // Ambil posisi tombol submit relatif terhadap layar
                const submitRect = submitBtn.getBoundingClientRect();
                const windowHeight = window.innerHeight;

                // Logika Deteksi:
                // Jika bagian ATAS tombol submit sudah masuk ke viewport (layar) 
                // DAN bagian BAWAH tombol submit belum lewat jauh ke atas
                // (Artinya tombol submit sedang terlihat di layar bagian bawah)
                const isSubmitVisible = (submitRect.top < windowHeight) && (submitRect.bottom > 0);

                if (isSubmitVisible) {
                    // GESER TOMBOL MERAH KE ATAS
                    // Default bottom-8 (2rem/32px). Kita naikkan jadi sekitar 100px
                    fabBtn.style.bottom = '100px'; 
                } else {
                    // KEMBALIKAN KE POSISI SEMULA
                    fabBtn.style.bottom = '2rem'; // Sama dengan class 'bottom-8'
                }
            });
        }
    });

    