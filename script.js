const API_BASE = "https://api.jolpi.ca/ergast/f1";

const teamColors = {
    "Ferrari": "#E80020", "Red Bull": "#3671C6", "Mercedes": "#27F4D2",
    "McLaren": "#FF8000", "Aston Martin": "#229971", "Alpine": "#0093CC",
    "Williams": "#64C4FF", "RB F1 Team": "#6692FF", "Sauber": "#52E252", 
    "Haas F1 Team": "#B6BABD", "Renault": "#FFF500", "Racing Point": "#F596C8",
    "AlphaTauri": "#2B4562", "Alfa Romeo": "#900000", "Toro Rosso": "#0000FF",
    "Lotus": "#FFB800", "Benetton": "#00A0DE"
};

async function getDriverPhoto(driverName) {
    const specialCases = {
        "Carlos Sainz": "Carlos Sainz Jr.",
        "Max Verstappen": "Max Verstappen",
        "Mick Schumacher": "Mick Schumacher"
    };

    try {
        let searchQuery = specialCases[driverName] || `${driverName} (racing driver)`;
        let url = `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(searchQuery)}&prop=pageimages&format=json&pithumbsize=200&redirects=1&origin=*`;
        
        let response = await fetch(url);
        let data = await response.json();
        let pages = data.query.pages;
        let pageId = Object.keys(pages)[0];

        if (pageId === "-1" || !pages[pageId].thumbnail) {
            url = `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(driverName)}&prop=pageimages&format=json&pithumbsize=200&redirects=1&origin=*`;
            response = await fetch(url);
            data = await response.json();
            pages = data.query.pages;
            pageId = Object.keys(pages)[0];
        }

        if (pageId !== "-1" && pages[pageId].thumbnail) {
            return pages[pageId].thumbnail.source;
        }
    } catch (e) {
        console.error("Errore foto:", e);
    }
    return "https://www.formula1.com/content/dam/fom-website/2018-redesign-assets/drivers/driver_fallback_image.png";
}

function setupYears() {
    const yearSelect = document.getElementById('yearSelect');
    const currentYear = new Date().getFullYear();
    for (let y = currentYear; y >= 1950; y--) {
        const opt = document.createElement('option');
        opt.value = y;
        opt.text = y;
        yearSelect.appendChild(opt);
    }
}

async function loadCalendar() {
    const year = document.getElementById('yearSelect').value;
    const raceSelect = document.getElementById('raceSelect');
    raceSelect.innerHTML = "<option>Caricamento...</option>";

    try {
        const res = await fetch(`${API_BASE}/${year}.json`);
        const data = await res.json();
        const races = data.MRData.RaceTable.Races;
        
        raceSelect.innerHTML = "";
        races.forEach(r => {
            const opt = document.createElement('option');
            opt.value = r.round;
            opt.text = `${r.round}. ${r.raceName}`;
            raceSelect.appendChild(opt);
        });
        
        // IMPOSTAZIONE DEFAULT: Seleziona il primo GP (indice 0)
        raceSelect.selectedIndex = 0;

    } catch (e) {
        raceSelect.innerHTML = "<option>Errore</option>";
    }
}

// Funzione per convertire il tempo "M:SS.mmm" in millisecondi per calcolare i distacchi
function timeToMillis(timeStr) {
    if (!timeStr || typeof timeStr !== 'string') return null;
    const parts = timeStr.split(':');
    if (parts.length > 1) {
        const mins = parseFloat(parts[0]);
        const secs = parseFloat(parts[1]);
        return (mins * 60 + secs) * 1000;
    }
    return parseFloat(parts[0]) * 1000;
}

// Funzione per formattare i millisecondi in stringa "+S.mmm"
function formatGap(millis) {
    if (millis === null) return "";
    return "+" + (millis / 1000).toFixed(3);
}

async function loadSessionData() {
    const year = document.getElementById('yearSelect').value;
    const round = document.getElementById('raceSelect').value;
    const type = document.getElementById('sessionSelect').value;
    const grid = document.getElementById('results-grid');
    const loader = document.getElementById('loader');
    const btn = document.getElementById('btnLoad');

    loader.style.display = 'block';
    grid.innerHTML = "";
    btn.disabled = true;

    try {
        const res = await fetch(`${API_BASE}/${year}/${round}/${type}.json`);
        const data = await res.json();
        const race = data.MRData.RaceTable.Races[0];
        
        if (!race) {
            grid.innerHTML = "<p style='text-align:center'>Dati non disponibili.</p>";
        } else {
            const results = type === 'qualifying' ? race.QualifyingResults : race.Results;
            
            let previousTimeMillis = null;

            for (const item of results) {
                const driver = item.Driver;
                const fullName = `${driver.givenName} ${driver.familyName}`;
                const photoUrl = await getDriverPhoto(fullName);
                const color = teamColors[item.Constructor.name] || "#444";

                let mainTime = "";
                let intervalText = "";

                // Gestione Tempi e Distacchi (Interval)
                if (type === 'qualifying') {
                    mainTime = item.Q3 || item.Q2 || item.Q1 || "N/A";
                    let currentMillis = timeToMillis(mainTime);
                    if (previousTimeMillis && currentMillis) {
                        intervalText = "INT: " + formatGap(currentMillis - previousTimeMillis);
                    }
                    previousTimeMillis = currentMillis;
                } else {
                    mainTime = item.Time ? item.Time.time : item.status;
                    // In gara l'API fornisce già il distacco dal primo in item.Time.millis (a volte)
                    // ma per l'intervallo tra piloti successivi lo calcoliamo noi se possibile
                    if (item.position === "1") {
                        intervalText = "LEADER";
                        previousTimeMillis = item.Time ? parseInt(item.Time.millis) : null;
                    } else if (item.Time) {
                        let currentMillis = parseInt(item.Time.millis);
                        if (previousTimeMillis) {
                            intervalText = "INT: " + formatGap(currentMillis - previousTimeMillis);
                        }
                        previousTimeMillis = currentMillis;
                    } else {
                        intervalText = item.status;
                    }
                }

                const card = `
                    <div class="driver-card" style="border-left-color: ${color}">
                        <div class="pos">${item.position}</div>
                        <div class="img-container">
                            <img src="${photoUrl}" class="driver-img" alt="${driver.familyName}">
                        </div>
                        <div class="info">
                            <div class="d-name">${fullName}</div>
                            <div class="t-name" style="color:${color}">${item.Constructor.name}</div>
                        </div>
                        <div class="timing">
                            <div class="main-time">${mainTime}</div>
                            <div class="gap">${intervalText}</div>
                        </div>
                    </div>
                `;
                grid.insertAdjacentHTML('beforeend', card);
            }
        }
    } catch (error) {
        grid.innerHTML = "<p>Errore caricamento dati.</p>";
    }

    loader.style.display = 'none';
    btn.disabled = false;
}

document.addEventListener('DOMContentLoaded', () => {
    setupYears();
    loadCalendar();
    document.getElementById('yearSelect').addEventListener('change', loadCalendar);
    document.getElementById('btnLoad').addEventListener('click', loadSessionData);
});